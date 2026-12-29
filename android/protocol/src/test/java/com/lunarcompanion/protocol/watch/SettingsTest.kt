package com.lunarcompanion.protocol.watch

import com.lunarcompanion.protocol.toHex
import java.time.LocalDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Test

/** The bytes follow the layouts in docs/protocol.md. */
class SettingsTest {
  private val plain = DeviceInfo.decode(deviceInfo())
  private val withAllDay = DeviceInfo.decode(deviceInfo(features = setOf(21)))
  private val exclusive =
      DeviceInfo.decode(deviceInfo(features = setOf(21), moreFeatures = setOf(1, 36)))

  private val evening = Schedule(enabled = true, startMinute = 22 * 60 + 30, endMinute = 7 * 60)
  private val allDay = Schedule(enabled = true)

  /** Checks both directions. */
  private fun check(bytes: String, setting: ScheduleSetting, schedule: Schedule, on: DeviceInfo) {
    assertEquals(bytes, setting.encode(schedule, on).toHex())
    assertEquals(schedule, setting.decode(hex(bytes), on))
  }

  @Test
  fun `measurements have a window and an interval`() {
    val schedule = evening.copy(interval = 30)
    check("01 16 1e 07 00 1e", ScheduleSetting.HEART_RATE, schedule, plain)
    check("00 16 1e 07 00 1e", ScheduleSetting.STRESS, schedule.copy(enabled = false), plain)
    assertThrows(IllegalArgumentException::class.java) {
      ScheduleSetting.HRV.encode(evening, plain)
    }
  }

  @Test
  fun `reminders have days`() {
    val workdays = Schedule(true, 9 * 60, 18 * 60, interval = 60, days = 0x1f)
    check("9f 09 00 12 00 3c", ScheduleSetting.MOVE_REMINDER, workdays, plain)
    val off = workdays.copy(enabled = false)
    check("1f 09 00 12 00 3c", ScheduleSetting.WATER_REMINDER, off, plain)
  }

  @Test
  fun `raise to wake has an old and a new form`() {
    check("01 16 1e 07 00", ScheduleSetting.RAISE_TO_WAKE, evening, plain)
    check("01 00 00 17 3b", ScheduleSetting.RAISE_TO_WAKE, allDay, plain)
    check("00 01 16 1e 07 00 00 00", ScheduleSetting.RAISE_TO_WAKE, evening, exclusive)
    check("01 00 00 00 00 00 00 00", ScheduleSetting.RAISE_TO_WAKE, allDay, exclusive)
    assertEquals(Key.RAISE_TO_WAKE, ScheduleSetting.RAISE_TO_WAKE.key(plain))
    assertEquals(Key.RAISE_TO_WAKE_2, ScheduleSetting.RAISE_TO_WAKE.key(exclusive))
  }

  @Test
  fun `quiet hours have three forms`() {
    val rest = " 00".repeat(10)
    val setting = ScheduleSetting.QUIET_HOURS
    val off = evening.copy(enabled = false)

    check("01 01 16 1e 07 00$rest", setting, evening, plain)
    check("01 01 00 00 17 3b$rest", setting, allDay, plain)
    check("00 00 16 1e 07 00$rest", setting, off, plain)

    check("00 01 16 1e 07 00$rest", setting, evening, withAllDay)
    check("01 01 00 00 00 00$rest", setting, allDay, withAllDay)
    check("00 00 16 1e 07 00$rest", setting, off, withAllDay)

    check("00 01 16 1e 07 00$rest", setting, evening, exclusive)
    check("01 00 00 00 17 3b$rest", setting, allDay, exclusive)
    check("00 00 16 1e 07 00$rest", setting, off, exclusive)
  }

  @Test
  fun `answers without content are not settings`() {
    for (setting in ScheduleSetting.entries) {
      assertNull("$setting", setting.decode(ByteArray(0), plain))
      assertNull("$setting", setting.decode(ByteArray(0), exclusive))
    }
    assertNull(ScheduleSetting.QUIET_HOURS.decode(hex("1f 01 16 1e 07 00"), plain))
    assertNull(Profile.decode(ByteArray(0)))
    assertEquals(emptyList<Alarm>(), Alarm.decodeAll(ByteArray(0)))
  }

  @Test
  fun `alarms carry their next date`() {
    val now = LocalDateTime.of(2026, 12, 31, 8, 0)
    val label = "4d 65 64 73" + " 00".repeat(17)
    val alarm = Alarm(3, true, 9, 15, days = 0, "Meds")
    assertEquals("03 80 1a 0c 1f 09 0f $label", alarm.encode(now).toHex())
    // 07:15 has passed, so the date moves into the next year.
    val early = alarm.copy(hour = 7, enabled = false, days = 0x41)
    assertEquals("03 41 1b 01 01 07 0f $label", early.encode(now).toHex())
    assertEquals(listOf(alarm, early), Alarm.decodeAll(alarm.encode(now) + early.encode(now)))
  }

  @Test
  fun `long alarm labels are cut between characters`() {
    val alarm = Alarm(0, true, 7, 0, 0, "दवाई लेने का समय")
    val bytes = alarm.encode(LocalDateTime.of(2026, 1, 1, 0, 0))
    assertEquals(28, bytes.size)
    // Six letters of three bytes and a space fit into 20 bytes.
    assertEquals("दवाई ले", Alarm.decodeAll(bytes).single().label)
  }

  @Test
  fun `profiles use small-endian floats`() {
    val profile = Profile(Gender.MALE, age = 30, heightCm = 175, weightKg = 70)
    val bytes = "00 01 1e 00 00 2f 43 00 00 8c 42 00 00 00 00"
    assertEquals(bytes, profile.encode().toHex())
    assertEquals(profile, Profile.decode(hex(bytes)))
    assertNull("pounds", Profile.decode(hex(bytes.replaceFirst("00", "01"))))
    assertNull("not set", Profile.decode(ByteArray(15)))
    // The watch may calculate with the value, and return a little less.
    assertEquals(profile, Profile.decode(hex(bytes.replace("00 00 8c 42", "ff ff 8b 42"))))
  }
}
