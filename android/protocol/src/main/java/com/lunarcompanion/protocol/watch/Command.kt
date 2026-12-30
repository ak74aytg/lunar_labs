package com.lunarcompanion.protocol.watch

import java.time.LocalDateTime
import java.time.ZoneOffset

/** What a message does with its key. */
internal object Flag {
  const val UPDATE = 0x00
  const val READ = 0x10
  const val CREATE = 0x20
  const val DELETE = 0x30
}

/** The keys this app understands. docs/protocol.md says where they come from. */
internal object Key {
  const val TIME = 0x0201
  const val TIME_ZONE = 0x0202
  const val BATTERY = 0x0203
  const val FIRMWARE = 0x0204
  const val PROFILE = 0x0206
  const val STEP_GOAL = 0x0207
  const val MOVE_REMINDER = 0x0209
  const val QUIET_HOURS = 0x020a
  const val RAISE_TO_WAKE = 0x020c
  const val HOUR_FORMAT = 0x020e
  const val ALARM = 0x0210
  const val FIND_PHONE = 0x0213
  const val HEART_RATE_SCHEDULE = 0x0216
  const val WATCH_FACE = 0x021f
  const val WATER_REMINDER = 0x0221
  const val FIND_WATCH = 0x0234
  const val STRESS_SCHEDULE = 0x0253
  const val RAISE_TO_WAKE_2 = 0x0271
  const val HRV_SCHEDULE = 0x029c
  const val IDENTITY = 0x0301
  const val SESSION = 0x0302
}

/** Something this app can send. An answer to it has the same key and flag. */
internal interface Message {
  val key: Int
  val flag: Int

  fun encode(): ByteArray
}

/**
 * A message this app can send. The constructor is private, so the functions below are the complete
 * list. None of them changes firmware, transfers files, resets the watch or switches it off.
 */
internal class Command
private constructor(
    override val key: Int,
    override val flag: Int,
    val data: ByteArray = ByteArray(0),
) : Message {
  override fun encode() = Frame(key, flag, data).encode()

  companion object {
    fun pair(id: Int) = Command(Key.IDENTITY, Flag.CREATE, id.toBytes(4))

    fun logIn(id: Int) = Command(Key.SESSION, Flag.CREATE, id.toBytes(4))

    fun readBattery() = Command(Key.BATTERY, Flag.READ)

    fun readFirmware() = Command(Key.FIRMWARE, Flag.READ)

    fun setTimeZone(offset: ZoneOffset) =
        Command(Key.TIME_ZONE, Flag.UPDATE, bytesOf(offset.totalSeconds / (15 * 60)))

    fun setTime(time: LocalDateTime) =
        Command(
            Key.TIME,
            Flag.UPDATE,
            with(time) {
              bytesOf(year - 2000, monthValue, dayOfMonth, hour, minute, second)
            },
        )

    fun findWatch() = Command(Key.FIND_WATCH, Flag.UPDATE)

    fun readFace() = Command(Key.WATCH_FACE, Flag.READ)

    /** Shows another clock face that is already on the watch. */
    fun setFace(number: Int) = Command(Key.WATCH_FACE, Flag.UPDATE, bytesOf(number))

    fun readRecords(type: HealthType) = Command(type.key, Flag.READ)

    /** Deletes the records the watch has just handed out. */
    fun deleteRecords(type: HealthType) = Command(type.key, Flag.DELETE)

    fun readStepGoal() = Command(Key.STEP_GOAL, Flag.READ)

    fun setStepGoal(steps: Int) = Command(Key.STEP_GOAL, Flag.UPDATE, steps.toBytes(4))

    fun readHourFormat() = Command(Key.HOUR_FORMAT, Flag.READ)

    fun setHourFormat(hour12: Boolean) =
        Command(Key.HOUR_FORMAT, Flag.UPDATE, bytesOf(if (hour12) 1 else 0))

    fun readProfile() = Command(Key.PROFILE, Flag.READ)

    fun setProfile(profile: Profile) = Command(Key.PROFILE, Flag.UPDATE, profile.encode())

    fun readSchedule(setting: ScheduleSetting, info: DeviceInfo) =
        Command(setting.key(info), Flag.READ)

    fun setSchedule(setting: ScheduleSetting, schedule: Schedule, info: DeviceInfo) =
        Command(setting.key(info), Flag.UPDATE, setting.encode(schedule, info))

    fun readAlarms() = Command(Key.ALARM, Flag.READ, bytesOf(ALL_ALARMS))

    fun createAlarm(alarm: Alarm, now: LocalDateTime) =
        Command(Key.ALARM, Flag.CREATE, alarm.encode(now))

    fun updateAlarm(alarm: Alarm, now: LocalDateTime) =
        Command(Key.ALARM, Flag.UPDATE, alarm.encode(now))

    fun deleteAlarm(id: Int): Command {
      require(id in Alarm.IDS) { "No such alarm" }
      return Command(Key.ALARM, Flag.DELETE, bytesOf(id))
    }

    private const val ALL_ALARMS = 0xff
  }
}
