package com.lunarcompanion.bridge

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.lunarcompanion.protocol.watch.Alarm
import com.lunarcompanion.protocol.watch.DaySummary
import com.lunarcompanion.protocol.watch.DayTimeline
import com.lunarcompanion.protocol.watch.Gender
import com.lunarcompanion.protocol.watch.Profile
import com.lunarcompanion.protocol.watch.Schedule
import com.lunarcompanion.protocol.watch.ScheduleSetting
import com.lunarcompanion.protocol.watch.SyncResult
import com.lunarcompanion.protocol.watch.WatchFaces
import com.lunarcompanion.protocol.watch.WatchState
import java.time.LocalDate
import java.time.LocalDateTime

// Field names must match src/watch/NativeLunarWatch.ts. Times are minutes after midnight, and days
// are numbered from 0 for Monday.

internal fun WatchState.toMap(ringing: Boolean): WritableMap = map {
  val info = info
  putBoolean("supported", supported)
  putString("phase", phase.name)
  putBoolean("paired", paired)
  putIntOrNull("battery", battery)
  putString("firmware", firmware)
  putBoolean("canBeFound", canBeFound)
  putBoolean("hasRecordsAndSettings", hasRecordsAndSettings)
  putArray(
      "schedules",
      ScheduleSetting.entries.filter { info != null && it.isOffered(info) }.toStrings(),
  )
  putString("syncing", syncing?.name)
  putBoolean("ringing", ringing)
  putString("error", error)
}

internal fun WatchFaces.toMap(): WritableMap = map {
  putInt("current", current)
  putArray("ids", ids?.let { Arguments.createArray().also { all -> it.forEach(all::pushInt) } })
}

internal fun SyncResult.toMap(): WritableMap = map {
  putInt("received", received)
  putInt("added", added)
}

internal fun DaySummary.toMap(day: LocalDate): WritableMap = map {
  putString("date", day.toString())
  putIntOrNull("steps", steps)
  putIntOrNull("distanceMeters", distanceMeters)
  putIntOrNull("kilocalories", kilocalories)
  putMap("heartRate", heartRate?.toMap())
  putMap("bloodOxygen", bloodOxygen?.toMap())
  putMap("hrv", hrv?.toMap())
  putMap("stress", stress?.toMap())
  putMap("sleep", sleep?.toMap())
}

private fun DaySummary.Readings.toMap(): WritableMap = map {
  putInt("latest", latest)
  putInt("latestMinute", latestAt.minuteOfDay())
  putInt("min", min)
  putInt("max", max)
  putInt("average", average)
  putInt("count", count)
}

private fun DaySummary.Sleep.toMap(): WritableMap = map {
  putInt("startMinute", start.minuteOfDay())
  putInt("endMinute", end.minuteOfDay())
  putInt("deep", deep)
  putInt("light", light)
  putInt("rem", rem)
  putInt("awake", awake)
}

internal fun DayTimeline.toMap(): WritableMap = map {
  putArray("steps", steps?.let { Arguments.createArray().also { hours -> it.forEach(hours::pushInt) } })
  putArray("heartRate", heartRate.toArray { it.toMap() })
  putArray("bloodOxygen", bloodOxygen.toArray { it.toMap() })
  putArray("hrv", hrv.toArray { it.toMap() })
  putArray("stress", stress.toArray { it.toMap() })
  putArray("sleep", sleep.toArray { it.toMap() })
}

private fun DayTimeline.Point.toMap(): WritableMap = map {
  putInt("minute", minute)
  putInt("value", value)
}

private fun DayTimeline.SleepStage.toMap(): WritableMap = map {
  putString("kind", kind.name)
  putInt("startMinute", startMinute)
  putInt("endMinute", endMinute)
}

internal fun Schedule.toMap(): WritableMap = map {
  putBoolean("enabled", enabled)
  putInt("startMinute", startMinute)
  putInt("endMinute", endMinute)
  putIntOrNull("interval", interval)
  putArray("days", days?.toDayNumbers())
}

internal fun ReadableMap.toSchedule() =
    Schedule(
        enabled = getBoolean("enabled"),
        startMinute = getInt("startMinute"),
        endMinute = getInt("endMinute"),
        interval = getIntOrNull("interval"),
        days = if (hasKey("days")) getArray("days")?.toDayBits() else null,
    )

internal fun Alarm.toMap(): WritableMap = map {
  putIntOrNull("id", id)
  putBoolean("enabled", enabled)
  putInt("minute", hour * 60 + minute)
  putArray("days", days.toDayNumbers())
  putString("label", label)
}

internal fun ReadableMap.toAlarm() =
    Alarm(
        id = getIntOrNull("id"),
        enabled = getBoolean("enabled"),
        hour = getInt("minute") / 60,
        minute = getInt("minute") % 60,
        days = requireNotNull(getArray("days")).toDayBits(),
        label = getString("label").orEmpty(),
    )

internal fun Profile.toMap(): WritableMap = map {
  putString("gender", gender.name)
  putInt("age", age)
  putInt("heightCm", heightCm)
  putInt("weightKg", weightKg)
}

internal fun ReadableMap.toProfile() =
    Profile(
        gender = Gender.valueOf(getString("gender").orEmpty()),
        age = getInt("age"),
        heightCm = getInt("heightCm"),
        weightKg = getInt("weightKg"),
    )

private fun LocalDateTime.minuteOfDay() = hour * 60 + minute

private fun Int.toDayNumbers(): WritableArray =
    Arguments.createArray().also { days ->
      (0..6).filter { this shr it and 1 == 1 }.forEach(days::pushInt)
    }

private fun ReadableArray.toDayBits() =
    (0 until size()).fold(0) { bits, index -> bits or (1 shl getInt(index)) }

private fun WritableMap.putIntOrNull(name: String, value: Int?) =
    if (value == null) putNull(name) else putInt(name, value)

private fun ReadableMap.getIntOrNull(name: String) =
    if (hasKey(name) && !isNull(name)) getInt(name) else null
