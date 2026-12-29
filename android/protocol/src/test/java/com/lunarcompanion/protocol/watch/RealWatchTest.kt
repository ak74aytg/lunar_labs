package com.lunarcompanion.protocol.watch

import com.lunarcompanion.protocol.toHex
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** What a real Lunar Discovery answered on 29 December 2026. Only its address is replaced. */
class RealWatchTest {
  private val info =
      DeviceInfo.decode(
          hex("ff ff ff ff") +
              hex("05 ff 05 02 05 03 05 0b 05 0d 05 05 05 0e 05 09 00") +
              text("LDISCOVERY2026_") +
              text("AA:BB:CC:DD:EE:FF") +
              text("JL707") +
              text("R1386") +
              text("YM03_R1388_LDISCOVERY2026") +
              hex("00 04 00 63") +
              text("AA:BB:CC:DD:EE:FF") +
              flags(40, 0, 1, 2, 3, 4, 5, 6, 11, 15, 21, 29) +
              text("") +
              flags(91, 1, 2, 5, 15, 26, 36, 42, 56, 65) +
              ByteArray(3)
      )

  private fun flags(size: Int, vararg on: Int) = ByteArray(size) { if (it in on) 1 else 0 }

  @Test
  fun `understands how the watch describes itself`() {
    assertEquals("LDISCOVERY2026_", info.name)
    assertEquals("JL707", info.platform)
    assertEquals("R1386", info.prototype)
    assertEquals("YM03_R1388_LDISCOVERY2026", info.firmwareFlag)
    assertEquals(
        HealthType.entries - HealthType.HRV,
        HealthType.entries.filter(info::measures),
    )
    assertEquals(
        ScheduleSetting.entries - ScheduleSetting.STRESS - ScheduleSetting.HRV,
        ScheduleSetting.entries.filter { it.isOffered(info) },
    )
    // Its own list of functions does not mention this, but Crest offers it on this chip.
    assertTrue(info.canBeFound)
  }

  @Test
  fun `logs in with the number the watch gave`() {
    assertEquals("ab 01 00 07 b1 b2 03 02 20 ff ff ff ff", Command.logIn(info.id).encode().toHex())
  }

  @Test
  fun `understands the settings of the watch`() {
    fun decoded(setting: ScheduleSetting, bytes: String) = setting.decode(hex(bytes), info)

    assertEquals(
        Schedule(enabled = true, interval = 30),
        decoded(ScheduleSetting.HEART_RATE, "01 00 00 17 3b 1e"),
    )
    // The switch for the whole day comes before the time window, although both are on.
    assertEquals(
        Schedule(enabled = true),
        decoded(ScheduleSetting.RAISE_TO_WAKE, "01 01 06 00 16 00 00 00"),
    )
    assertEquals(
        Schedule(enabled = false, startMinute = 22 * 60, endMinute = 6 * 60),
        decoded(
            ScheduleSetting.QUIET_HOURS,
            "00 00 16 00 06 00 00 00 00 00 00 00 00 00 00 00",
        ),
    )
    // Never set up.
    assertEquals(
        Schedule(enabled = false, endMinute = 0, interval = 1, days = 0),
        decoded(ScheduleSetting.WATER_REMINDER, "00 00 00 00 00 00"),
    )
    // The watch leaves out the last four bytes that this app sends.
    assertEquals(
        Profile(Gender.MALE, age = 30, heightCm = 175, weightKg = 70),
        Profile.decode(hex("00 01 1e 00 00 2f 43 00 00 8c 42")),
    )
    assertEquals(emptyList<Alarm>(), Alarm.decodeAll(ByteArray(0)))
  }

  @Test
  fun `understands complete messages of the watch`() {
    val answers =
        listOf(
            "ab 11 00 04 44 b8 03 02 20 00",
            "ab 11 00 04 8f 7d 02 03 10 4a",
            "ab 11 00 06 24 f5 02 04 10 00 00 08",
        )
    val frames = FrameReader().add(hex(answers.joinToString(" ")))
    assertEquals(listOf(Key.SESSION, Key.BATTERY, Key.FIRMWARE), frames.map { it.key })
    assertEquals(listOf("00", "4a", "00 00 08"), frames.map { it.data.toHex() })
    assertTrue(frames.all { it.reply && !it.refused })
  }
}
