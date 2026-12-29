package com.lunarcompanion.protocol.watch

import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime

/** Kinds of measurements the watch stores. Every record starts with the time. */
enum class HealthType(internal val key: Int, internal val size: Int) {
  ACTIVITY(0x0502, 16),
  HEART_RATE(0x0503, 6),
  SLEEP(0x0505, 7),
  BLOOD_OXYGEN(0x0509, 6),
  HRV(0x050a, 6),
  STRESS(0x050d, 6),
}

/** One measurement, kept as the watch sent it so that it can be read differently later. */
class HealthRecord(val type: HealthType, val bytes: ByteArray) {
  /** Seconds since the start of 2000 on the watch's clock, which shows local time. */
  val seconds: Long = ByteReader(bytes).int32().toLong() and 0xffffffff

  val time: LocalDateTime
    get() = EPOCH.plusSeconds(seconds)

  /** What follows the time. */
  internal fun values() = ByteReader(bytes.copyOfRange(4, bytes.size))

  companion object {
    private val EPOCH: LocalDateTime = LocalDate.of(2000, 1, 1).atStartOfDay()

    fun secondsAt(time: LocalDateTime): Long = Duration.between(EPOCH, time).seconds

    internal fun decodeAll(type: HealthType, data: ByteArray): List<HealthRecord> =
        (0 until data.size / type.size).map {
          HealthRecord(type, data.copyOfRange(it * type.size, (it + 1) * type.size))
        }
  }
}

/** One day of measurements. A part is null if there is nothing to base it on. */
data class DaySummary(
    val steps: Int?,
    val distanceMeters: Int?,
    val kilocalories: Int?,
    val heartRate: Readings?,
    val bloodOxygen: Readings?,
    val hrv: Readings?,
    val stress: Readings?,
    /** The longest sleep between noon of the day before and noon of this day. */
    val sleep: Sleep?,
) {
  data class Readings(
      val latest: Int,
      val latestAt: LocalDateTime,
      val min: Int,
      val max: Int,
      val average: Int,
      val count: Int,
  )

  /** Durations in minutes. */
  data class Sleep(
      val start: LocalDateTime,
      val end: LocalDateTime,
      val deep: Int,
      val light: Int,
      val rem: Int,
      val awake: Int,
  )

  companion object {
    /** The earliest time whose records matter for [day]. */
    fun startOf(day: LocalDate): LocalDateTime = day.minusDays(1).atTime(12, 0)

    fun endOf(day: LocalDate): LocalDateTime = day.plusDays(1).atStartOfDay()

    fun of(day: LocalDate, records: List<HealthRecord>): DaySummary {
      val byType = records.sortedBy { it.seconds }.groupBy { it.type }
      val today = { type: HealthType ->
        byType[type].orEmpty().filter { it.time.toLocalDate() == day }
      }
      val activity = activity(today(HealthType.ACTIVITY))
      return DaySummary(
          steps = activity?.steps?.toInt(),
          distanceMeters = activity?.distance?.let { (it / UNITS).toInt() },
          kilocalories = activity?.calories?.let { (it / UNITS).toInt() },
          heartRate = readings(today(HealthType.HEART_RATE)),
          bloodOxygen = readings(today(HealthType.BLOOD_OXYGEN), max = 100),
          hrv = readings(today(HealthType.HRV)),
          stress = readings(today(HealthType.STRESS)),
          sleep = sleep(byType[HealthType.SLEEP].orEmpty(), startOf(day), day.atTime(12, 0)),
      )
    }

    /** The watch counts distance and calories in ten-thousandths of a metre and kilocalorie. */
    private const val UNITS = 10_000
  }
}

private class Activity(val steps: Long, val calories: Long, val distance: Long)

/**
 * The watch reports totals since midnight. A lower total than before means that it started over,
 * for example after its battery ran out.
 */
private fun activity(records: List<HealthRecord>): Activity? {
  val samples =
      records
          // This one still carries the total of the day before.
          .filter { it.time.hour != 0 || it.time.minute != 0 }
          .map {
            val values = it.values()
            values.int8() // kind of movement
            Activity(
                steps = values.int24().toLong(),
                calories = values.int32().toLong(),
                distance = values.int32().toLong(),
            )
          }
  if (samples.isEmpty()) return null
  fun total(value: (Activity) -> Long): Long {
    var sum = 0L
    var previous: Activity? = null
    for (sample in samples) {
      val before = previous
      val startedOver = before == null || sample.steps < before.steps
      sum += value(sample) - if (startedOver) 0 else value(before)
      previous = sample
    }
    return sum.coerceAtLeast(0)
  }
  return Activity(total { it.steps }, total { it.calories }, total { it.distance })
}

/** 0 means that a measurement failed. */
private fun readings(records: List<HealthRecord>, max: Int = 254): DaySummary.Readings? {
  val found = records.map { it.time to it.values().int8() }.filter { it.second in 1..max }
  if (found.isEmpty()) return null
  val values = found.map { it.second }
  return DaySummary.Readings(
      latest = values.last(),
      latestAt = found.last().first,
      min = values.min(),
      max = values.max(),
      average = Math.round(values.average()).toInt(),
      count = values.size,
  )
}

private object SleepMode {
  const val DEEP = 1
  const val LIGHT = 2
  const val AWAKE = 3
  const val REM = 9
  val STAGES = setOf(DEEP, LIGHT, AWAKE, REM)
  /** Ends the last stage. Other numbers mark a start or carry totals and scores. */
  const val END = 34
}

private class Stage(val mode: Int, val start: LocalDateTime, val end: LocalDateTime) {
  val length: Duration = Duration.between(start, end)
}

/** Crest treats a gap this long as missing data. */
private val LONG_GAP = Duration.ofHours(4)

/** Finds the longest sleep. A stage lasts until the next record. */
private fun sleep(
    records: List<HealthRecord>,
    from: LocalDateTime,
    until: LocalDateTime,
): DaySummary.Sleep? {
  val stages =
      records
          .filter { it.time >= from && it.time < until }
          .map { it.time to it.values().int8() }
          .filter { (_, mode) -> mode in SleepMode.STAGES || mode == SleepMode.END }
          .zipWithNext { (start, mode), (end, _) -> Stage(mode, start, end) }
          .filter { it.mode in SleepMode.STAGES && !it.length.isZero && it.length < LONG_GAP }
  val periods = mutableListOf<MutableList<Stage>>()
  for (stage in stages) {
    val previous = periods.lastOrNull()?.last()
    if (previous == null || Duration.between(previous.end, stage.start) >= LONG_GAP) {
      periods += mutableListOf(stage)
    } else {
      periods.last() += stage
    }
  }
  fun List<Stage>.seconds() = sumOf { it.length.seconds }
  val longest = periods.maxByOrNull { it.seconds() } ?: return null
  fun minutes(mode: Int) = (longest.filter { it.mode == mode }.seconds() / 60).toInt()
  return DaySummary.Sleep(
      start = longest.first().start,
      end = longest.last().end,
      deep = minutes(SleepMode.DEEP),
      light = minutes(SleepMode.LIGHT),
      rem = minutes(SleepMode.REM),
      awake = minutes(SleepMode.AWAKE),
  )
}
