package com.lunarcompanion.protocol.watch

import com.lunarcompanion.protocol.watch.DeviceInfo.Feature
import java.time.LocalDateTime
import kotlin.math.roundToInt

private const val LAST_MINUTE = 24 * 60 - 1

/** When a function of the watch runs. Times are minutes after midnight. */
data class Schedule(
    val enabled: Boolean,
    val startMinute: Int = 0,
    val endMinute: Int = LAST_MINUTE,
    /** Minutes between two measurements or reminders, for functions that repeat. */
    val interval: Int? = null,
    /** One bit per day from Monday (1) to Sunday (64), for functions that have them. */
    val days: Int? = null,
) {
  init {
    require(startMinute in 0..LAST_MINUTE && endMinute in 0..LAST_MINUTE) { "Invalid time" }
    require(interval == null || interval in 1..255) { "Invalid interval" }
    require(days == null || days in 0..ALL_DAYS) { "Invalid days" }
  }

  internal val allDay
    get() = startMinute == 0 && endMinute == LAST_MINUTE

  companion object {
    const val ALL_DAYS = 0x7f
  }
}

/** The functions of the watch that have a [Schedule]. */
enum class ScheduleSetting {
  HEART_RATE,
  STRESS,
  HRV,
  RAISE_TO_WAKE,
  QUIET_HOURS,
  MOVE_REMINDER,
  WATER_REMINDER;

  /** Whether the watch says that it has this setting. */
  fun isOffered(info: DeviceInfo) =
      when (this) {
        HEART_RATE -> info.measures(HealthType.HEART_RATE)
        STRESS -> info.has(Feature.STRESS_SCHEDULE)
        HRV -> info.has(Feature.HRV_SCHEDULE)
        WATER_REMINDER -> info.has(Feature.WATER_REMINDER)
        // Crest offers these on every watch that uses this protocol.
        RAISE_TO_WAKE,
        QUIET_HOURS,
        MOVE_REMINDER -> true
      }

  internal fun key(info: DeviceInfo) =
      when (this) {
        HEART_RATE -> Key.HEART_RATE_SCHEDULE
        STRESS -> Key.STRESS_SCHEDULE
        HRV -> Key.HRV_SCHEDULE
        RAISE_TO_WAKE ->
            if (info.has(Feature.RAISE_TO_WAKE_2)) Key.RAISE_TO_WAKE_2 else Key.RAISE_TO_WAKE
        QUIET_HOURS -> Key.QUIET_HOURS
        MOVE_REMINDER -> Key.MOVE_REMINDER
        WATER_REMINDER -> Key.WATER_REMINDER
      }

  internal fun encode(schedule: Schedule, info: DeviceInfo): ByteArray =
      with(schedule) {
        when (this@ScheduleSetting) {
          HEART_RATE,
          STRESS,
          HRV -> window(enabled) + requireNotNull(interval) { "Interval missing" }.toByte()
          MOVE_REMINDER,
          WATER_REMINDER -> {
            val days = requireNotNull(days) { "Days missing" }
            bytesOf((if (enabled) 0x80 else 0) or days) +
                times() +
                requireNotNull(interval) { "Interval missing" }.toByte()
          }
          RAISE_TO_WAKE ->
              when {
                !info.has(Feature.RAISE_TO_WAKE_2) -> window(enabled)
                enabled && allDay -> bytesOf(1) + ByteArray(WINDOW + 2)
                else -> bytesOf(0) + window(enabled) + ByteArray(2)
              }
          QUIET_HOURS -> {
            // The first byte is a switch for the whole day. Watches differ in how it combines
            // with the time window.
            val wholeDay = enabled && allDay
            when {
              info.has(Feature.QUIET_HOURS_EXCLUSIVE) ->
                  bytesOf(if (wholeDay) 1 else 0) + window(enabled && !wholeDay)
              info.has(Feature.QUIET_HOURS_ALL_DAY) ->
                  if (wholeDay) bytesOf(1, 1) + ByteArray(WINDOW - 1)
                  else bytesOf(0) + window(enabled)
              else -> bytesOf(if (enabled) 1 else 0) + window(enabled)
            } + ByteArray(2 * WINDOW)
          }
        }
      }

  /** Returns null if the watch did not say anything useful. */
  internal fun decode(data: ByteArray, info: DeviceInfo): Schedule? {
    val reader = ByteReader(data)
    return when (this) {
      HEART_RATE,
      STRESS,
      HRV -> {
        if (data.size <= WINDOW) return null
        reader.window().copy(interval = reader.interval())
      }
      MOVE_REMINDER,
      WATER_REMINDER -> {
        if (data.size <= WINDOW) return null
        val first = reader.int8()
        Schedule(
            enabled = first and 0x80 != 0,
            startMinute = reader.minute(),
            endMinute = reader.minute(),
            interval = reader.interval(),
            days = first and Schedule.ALL_DAYS,
        )
      }
      RAISE_TO_WAKE ->
          when {
            !info.has(Feature.RAISE_TO_WAKE_2) -> if (data.size < WINDOW) null else reader.window()
            data.size <= WINDOW -> null
            else -> if (reader.int8() == 1) Schedule(enabled = true) else reader.window()
          }
      // Crest ignores an answer that starts with 1f.
      QUIET_HOURS -> {
        if (data.size <= WINDOW || data[0] == 0x1f.toByte()) return null
        val hasAllDay =
            info.has(Feature.QUIET_HOURS_EXCLUSIVE) || info.has(Feature.QUIET_HOURS_ALL_DAY)
        // On other watches, the first byte only repeats the switch of the window.
        if (reader.int8() == 1 && hasAllDay) Schedule(enabled = true) else reader.window()
      }
    }
  }

  private fun Schedule.window(enabled: Boolean) = bytesOf(if (enabled) 1 else 0) + times()

  private fun Schedule.times() =
      bytesOf(startMinute / 60, startMinute % 60, endMinute / 60, endMinute % 60)

  private fun ByteReader.minute() = (int8() * 60 + int8()).coerceAtMost(LAST_MINUTE)

  private fun ByteReader.interval() = int8().coerceAtLeast(1)

  private fun ByteReader.window() =
      Schedule(enabled = int8() == 1, startMinute = minute(), endMinute = minute())

  private companion object {
    /** Bytes of a switch and two times. */
    const val WINDOW = 5
  }
}

data class Alarm(
    /** Null until the alarm is saved. */
    val id: Int?,
    val enabled: Boolean,
    val hour: Int,
    val minute: Int,
    /** One bit per day from Monday (1) to Sunday (64). 0 rings once. */
    val days: Int,
    val label: String,
) {
  init {
    require(id == null || id in IDS) { "Invalid alarm" }
    require(hour in 0..23 && minute in 0..59) { "Invalid time" }
    require(days in 0..Schedule.ALL_DAYS) { "Invalid days" }
  }

  /** The date matters for alarms that ring once: today, or tomorrow if the time has passed. */
  internal fun encode(now: LocalDateTime): ByteArray {
    val today = now.toLocalDate().atTime(hour, minute)
    val next = if (today > now) today else today.plusDays(1)
    return bytesOf(
        requireNotNull(id) { "Alarm has no number" },
        (if (enabled) 0x80 else 0) or days,
        next.year - 2000,
        next.monthValue,
        next.dayOfMonth,
        hour,
        minute,
    ) + label.toField(LABEL)
  }

  companion object {
    internal val IDS = 0..254
    private const val LABEL = 21
    private const val SIZE = 28

    internal fun decodeAll(data: ByteArray): List<Alarm> =
        (0 until data.size / SIZE).map {
          val reader = ByteReader(data.copyOfRange(it * SIZE, (it + 1) * SIZE))
          val id = reader.int8()
          val switchAndDays = reader.int8()
          reader.bytes(3) // date
          Alarm(
              id = id,
              enabled = switchAndDays and 0x80 != 0,
              hour = reader.int8().coerceAtMost(23),
              minute = reader.int8().coerceAtMost(59),
              days = switchAndDays and Schedule.ALL_DAYS,
              label = reader.text(),
          )
        }
  }
}

/** The order is the one the watch uses. */
enum class Gender {
  FEMALE,
  MALE,
  UNSPECIFIED,
}

/** Lets the watch estimate distance and calories. */
data class Profile(val gender: Gender, val age: Int, val heightCm: Int, val weightKg: Int) {
  init {
    require(age in 1..120) { "Invalid age" }
    require(heightCm in 50..250) { "Invalid height" }
    require(weightKg in 20..300) { "Invalid weight" }
  }

  internal fun encode() =
      bytesOf(METRIC, gender.ordinal, age) +
          heightCm.toFloat().littleEndian() +
          weightKg.toFloat().littleEndian() +
          ByteArray(4) // user number, always 0 in Crest

  companion object {
    private const val METRIC = 0

    /** Returns null if the watch has no usable profile. */
    internal fun decode(data: ByteArray): Profile? {
      val reader = ByteReader(data)
      if (reader.int8() != METRIC) return null
      val gender = Gender.entries.getOrNull(reader.int8()) ?: Gender.UNSPECIFIED
      return try {
        Profile(gender, reader.int8(), reader.float().roundToInt(), reader.float().roundToInt())
      } catch (e: IllegalArgumentException) {
        null
      }
    }

    private fun Float.littleEndian() = Integer.reverseBytes(toRawBits()).toBytes(4)

    private fun ByteReader.float() = Float.fromBits(Integer.reverseBytes(int32()))
  }
}
