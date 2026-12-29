package com.lunarcompanion.protocol.watch

import com.lunarcompanion.protocol.watch.DaySummary.Readings
import com.lunarcompanion.protocol.watch.DaySummary.Sleep
import java.time.LocalDate
import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class HealthTest {
  private val day = LocalDate.of(2026, 12, 29)

  private fun at(hour: Int, minute: Int = 0, on: LocalDate = day) = on.atTime(hour, minute)

  private fun record(type: HealthType, time: LocalDateTime, vararg values: Int): HealthRecord {
    val bytes = HealthRecord.secondsAt(time).toInt().toBytes(4) + bytesOf(*values)
    return HealthRecord(type, bytes.copyOf(type.size))
  }

  /** Totals since midnight, in the units people use. */
  private fun activity(time: LocalDateTime, steps: Int, kcal: Int = 0, meters: Int = 0) =
      HealthRecord(
          HealthType.ACTIVITY,
          HealthRecord.secondsAt(time).toInt().toBytes(4) +
              bytesOf(0) +
              steps.toBytes(3) +
              (kcal * 10_000).toBytes(4) +
              (meters * 10_000).toBytes(4),
      )

  private fun sleep(vararg marks: Pair<LocalDateTime, Int>) =
      marks.map { (time, mode) -> record(HealthType.SLEEP, time, mode) }

  private fun of(records: List<HealthRecord>) = DaySummary.of(day, records)

  @Test
  fun `time counts from 2000 on the clock of the watch`() {
    // 27 years with 7 leap days, minus the last two days of December, plus 12:34:56.
    val seconds = ((27L * 365 + 7 - 3) * 24 + 12) * 3600 + 34 * 60 + 56
    val bytes = seconds.toInt().toBytes(4) + bytesOf(72, 0)
    val record = HealthRecord.decodeAll(HealthType.HEART_RATE, bytes).single()
    assertEquals(LocalDateTime.of(2026, 12, 29, 12, 34, 56), record.time)
    assertEquals(seconds, record.seconds)
  }

  @Test
  fun `an empty day has no values`() {
    val empty = DaySummary(null, null, null, null, null, null, null, null)
    assertEquals(empty, of(emptyList()))
    assertEquals(empty, of(listOf(activity(at(10, on = day.plusDays(1)), 500))))
  }

  @Test
  fun `the last total of the day counts`() {
    val summary =
        of(
            listOf(
                activity(at(18), 6000, kcal = 210, meters = 4200),
                // Midnight still shows the total of the day before.
                activity(at(0), 9999, kcal = 400, meters = 7000),
                activity(at(9), 1000, kcal = 40, meters = 700),
            )
        )
    assertEquals(6000, summary.steps)
    assertEquals(210, summary.kilocalories)
    assertEquals(4200, summary.distanceMeters)
  }

  @Test
  fun `steps survive a restart of the watch`() {
    val records =
        listOf(
            activity(at(9), 1000, meters = 700),
            activity(at(12), 4000, meters = 2800),
            activity(at(13), 200, meters = 140),
            activity(at(18), 1500, meters = 1000),
        )
    assertEquals(5500, of(records).steps)
    assertEquals(3800, of(records).distanceMeters)
  }

  @Test
  fun `readings leave out failed measurements`() {
    val records =
        listOf(
            record(HealthType.HEART_RATE, at(8), 60),
            record(HealthType.HEART_RATE, at(9), 0),
            record(HealthType.HEART_RATE, at(11), 95),
            record(HealthType.HEART_RATE, at(10), 70),
            record(HealthType.HEART_RATE, at(12), 255),
            record(HealthType.BLOOD_OXYGEN, at(8), 97),
            record(HealthType.BLOOD_OXYGEN, at(9), 180),
        )
    assertEquals(Readings(95, at(11), 60, 95, average = 75, count = 3), of(records).heartRate)
    assertEquals(Readings(97, at(8), 97, 97, average = 97, count = 1), of(records).bloodOxygen)
    assertNull(of(records).stress)
  }

  @Test
  fun `a night belongs to the day it ends on`() {
    val before = day.minusDays(1)
    val night =
        sleep(
            at(22, 50, before) to 17,
            at(23, 0, before) to 2,
            at(0, 0) to 1,
            at(1, 30) to 9,
            at(2, 0) to 3,
            at(2, 10) to 2,
            // Scores and totals are not stages.
            at(2, 10) to 18,
            at(6, 40) to 34,
        )
    // The last stage is longer than four hours, which counts as missing data.
    assertEquals(
        Sleep(at(23, 0, before), at(2, 10), deep = 90, light = 60, rem = 30, awake = 10),
        of(night).sleep,
    )
    assertNull(DaySummary.of(before, night).sleep)
  }

  @Test
  fun `a break in the night is not sleep`() {
    val night =
        sleep(
            at(1) to 2,
            at(3) to 34,
            at(4) to 17,
            at(4) to 1,
            at(5) to 34,
        )
    assertEquals(
        Sleep(at(1), at(5), deep = 60, light = 120, rem = 0, awake = 0),
        of(night).sleep,
    )
  }

  @Test
  fun `a start takes nothing from the stage reported with it`() {
    val expected = Sleep(at(1), at(3), deep = 60, light = 60, rem = 0, awake = 0)
    val rest = listOf(at(2) to 1, at(3) to 34)
    assertEquals(expected, of(sleep(at(1) to 17, at(1) to 2, *rest.toTypedArray())).sleep)
    assertEquals(expected, of(sleep(at(1) to 2, at(1) to 17, *rest.toTypedArray())).sleep)
  }

  @Test
  fun `a nap does not stretch the night`() {
    val before = day.minusDays(1)
    val records =
        sleep(
            at(14, 0, before) to 2,
            at(15, 0, before) to 34,
            at(23, 0, before) to 2,
            at(2) to 1,
            at(4) to 34,
        )
    assertEquals(
        Sleep(at(23, 0, before), at(4), deep = 120, light = 180, rem = 0, awake = 0),
        of(records).sleep,
    )
  }

  @Test
  fun `a start without stages says nothing`() {
    assertNull(of(sleep(at(1) to 17, at(3) to 34)).sleep)
    assertNull(of(sleep(at(1) to 2)).sleep)
  }

  @Test
  fun `the timeline puts steps into the hour in which they were taken`() {
    val records =
        listOf(
            // Midnight still shows the total of the day before.
            activity(at(0), 9999),
            activity(at(9), 1000),
            activity(at(9, 30), 1400),
            activity(at(12), 4000),
            // The watch started over.
            activity(at(13, 5), 200),
            activity(at(18), 1500),
        )
    val hours = checkNotNull(DayTimeline.of(day, records).steps)
    assertEquals(24, hours.size)
    assertEquals(
        mapOf(8 to 1000, 9 to 400, 11 to 2600, 13 to 200, 17 to 1300),
        hours.withIndex().filter { it.value > 0 }.associate { it.index to it.value },
    )
    assertEquals(of(records).steps, hours.sum())
  }

  @Test
  fun `the timeline leaves out what the summary leaves out`() {
    val records =
        listOf(
            record(HealthType.HEART_RATE, at(9), 0),
            record(HealthType.HEART_RATE, at(10, 15), 70),
            record(HealthType.HEART_RATE, at(8), 60),
            record(HealthType.HEART_RATE, at(8, on = day.plusDays(1)), 99),
            record(HealthType.BLOOD_OXYGEN, at(9), 180),
        )
    val timeline = DayTimeline.of(day, records)
    assertEquals(
        listOf(DayTimeline.Point(480, 60), DayTimeline.Point(615, 70)),
        timeline.heartRate,
    )
    assertEquals(emptyList<DayTimeline.Point>(), timeline.bloodOxygen)
    assertNull(timeline.steps)
  }

  @Test
  fun `the timeline has the stages of the night around midnight`() {
    val before = day.minusDays(1)
    val records =
        sleep(
            at(14, 0, before) to 2,
            at(15, 0, before) to 34,
            at(23, 0, before) to 2,
            at(1) to 1,
            at(2) to 9,
            at(3) to 3,
            at(3, 10) to 34,
        )
    assertEquals(
        listOf(
            DayTimeline.SleepStage(DayTimeline.SleepKind.LIGHT, -60, 60),
            DayTimeline.SleepStage(DayTimeline.SleepKind.DEEP, 60, 120),
            DayTimeline.SleepStage(DayTimeline.SleepKind.REM, 120, 180),
            DayTimeline.SleepStage(DayTimeline.SleepKind.AWAKE, 180, 190),
        ),
        DayTimeline.of(day, records).sleep,
    )
  }
}
