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

/**
 * When the measurements behind a [DaySummary] were taken. Leaves out the same records, so the two
 * always agree. Minutes count from the start of the day.
 */
data class DayTimeline(
    /** Steps in each of the 24 hours, or null if there is nothing to base them on. */
    val steps: List<Int>?,
    val heartRate: List<Point>,
    val bloodOxygen: List<Point>,
    val hrv: List<Point>,
    val stress: List<Point>,
    /** The stages of [DaySummary.sleep] in order. Those before midnight start at negative minutes. */
    val sleep: List<SleepStage>,
) {
  data class Point(val minute: Int, val value: Int)

  enum class SleepKind {
    DEEP,
    LIGHT,
    REM,
    AWAKE,
  }

  data class SleepStage(val kind: SleepKind, val startMinute: Int, val endMinute: Int)

  companion object {
    fun of(day: LocalDate, records: List<HealthRecord>): DayTimeline {
      val byType = records.sortedBy { it.seconds }.groupBy { it.type }
      val today = { type: HealthType ->
        byType[type].orEmpty().filter { it.time.toLocalDate() == day }
      }
      val minute = { time: LocalDateTime ->
        Math.floorDiv(Duration.between(day.atStartOfDay(), time).seconds, 60L).toInt()
      }
      val points = { type: HealthType, max: Int ->
        validReadings(today(type), max).map { (time, value) -> Point(minute(time), value) }
      }
      val night =
          longestSleep(
              byType[HealthType.SLEEP].orEmpty(),
              DaySummary.startOf(day),
              day.atTime(12, 0),
          )
      return DayTimeline(
          steps = hourlySteps(today(HealthType.ACTIVITY)),
          heartRate = points(HealthType.HEART_RATE, MAX_READING),
          bloodOxygen = points(HealthType.BLOOD_OXYGEN, 100),
          hrv = points(HealthType.HRV, MAX_READING),
          stress = points(HealthType.STRESS, MAX_READING),
          sleep =
              night.orEmpty().map {
                SleepStage(SleepMode.kind(it.mode), minute(it.start), minute(it.end))
              },
      )
    }
  }
}

private class Activity(val steps: Long, val calories: Long, val distance: Long)

/**
 * What each record adds to the one before. The watch reports totals since midnight. A lower total
 * than before means that it started over, for example after its battery ran out.
 */
private fun increments(records: List<HealthRecord>): List<Pair<LocalDateTime, Activity>> {
  val samples =
      records
          // This one still carries the total of the day before.
          .filter { it.time.hour != 0 || it.time.minute != 0 }
          .map {
            val values = it.values()
            values.int8() // kind of movement
            it.time to
                Activity(
                    steps = values.int24().toLong(),
                    calories = values.int32().toLong(),
                    distance = values.int32().toLong(),
                )
          }
  return samples.mapIndexed { index, (time, sample) ->
    val before = samples.getOrNull(index - 1)?.second
    if (before == null || sample.steps < before.steps) {
      time to sample
    } else {
      time to
          Activity(
              steps = sample.steps - before.steps,
              calories = sample.calories - before.calories,
              distance = sample.distance - before.distance,
          )
    }
  }
}

private fun activity(records: List<HealthRecord>): Activity? {
  val added = increments(records).map { it.second }
  if (added.isEmpty()) return null
  fun total(value: (Activity) -> Long) = added.sumOf(value).coerceAtLeast(0)
  return Activity(total { it.steps }, total { it.calories }, total { it.distance })
}

/** A record made at ten o'clock sharp tells what happened in the hour before. */
private fun hourlySteps(records: List<HealthRecord>): List<Int>? {
  val added = increments(records)
  if (added.isEmpty()) return null
  val hours = IntArray(24)
  for ((time, activity) in added) {
    hours[time.minusSeconds(1).hour] += activity.steps.toInt()
  }
  return hours.toList()
}

private const val MAX_READING = 254

/** 0 means that a measurement failed. */
private fun validReadings(records: List<HealthRecord>, max: Int) =
    records.map { it.time to it.values().int8() }.filter { it.second in 1..max }

private fun readings(records: List<HealthRecord>, max: Int = MAX_READING): DaySummary.Readings? {
  val found = validReadings(records, max)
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

  fun kind(stage: Int) =
      when (stage) {
        DEEP -> DayTimeline.SleepKind.DEEP
        LIGHT -> DayTimeline.SleepKind.LIGHT
        REM -> DayTimeline.SleepKind.REM
        else -> DayTimeline.SleepKind.AWAKE
      }
}

private class Stage(val mode: Int, val start: LocalDateTime, val end: LocalDateTime) {
  val length: Duration = Duration.between(start, end)
}

/** Crest treats a gap this long as missing data. */
private val LONG_GAP = Duration.ofHours(4)

private fun List<Stage>.seconds() = sumOf { it.length.seconds }

/** The stages of the longest sleep. A stage lasts until the next record. */
private fun longestSleep(
    records: List<HealthRecord>,
    from: LocalDateTime,
    until: LocalDateTime,
): List<Stage>? {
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
  return periods.maxByOrNull { it.seconds() }
}

private fun sleep(
    records: List<HealthRecord>,
    from: LocalDateTime,
    until: LocalDateTime,
): DaySummary.Sleep? {
  val longest = longestSleep(records, from, until) ?: return null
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
