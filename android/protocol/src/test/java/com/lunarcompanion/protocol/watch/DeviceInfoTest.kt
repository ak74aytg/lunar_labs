package com.lunarcompanion.protocol.watch

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class DeviceInfoTest {
  @Test
  fun `reads names and addresses`() {
    val info = DeviceInfo.decode(deviceInfo())
    assertEquals(WATCH_ID, info.id)
    assertEquals("LDISCOVERY", info.name)
    assertEquals("JL", info.platform)
    assertEquals("LD26", info.prototype)
    assertEquals("flag", info.firmwareFlag)
    assertEquals("AA:BB:CC:DD:EE:00", info.classicAddress)
  }

  @Test
  fun `knows what the watch measures`() {
    val info = DeviceInfo.decode(deviceInfo(listOf(HealthType.HEART_RATE, HealthType.HRV)))
    assertEquals(
        listOf(HealthType.HEART_RATE, HealthType.HRV),
        HealthType.entries.filter(info::measures),
    )
  }

  @Test
  fun `knows what the watch can do`() {
    // The position of every function in the answer, as in Crest.
    val expected =
        mapOf(
            6 to ScheduleSetting.WATER_REMINDER,
            100 + 13 to ScheduleSetting.STRESS,
            100 + 80 to ScheduleSetting.HRV,
        )
    for ((position, setting) in expected) {
      val info =
          if (position < 100) DeviceInfo.decode(deviceInfo(features = setOf(position)))
          else DeviceInfo.decode(deviceInfo(moreFeatures = setOf(position - 100)))
      val others = expected.values - setting
      assertTrue("$setting", setting.isOffered(info))
      assertFalse("$setting", others.any { it.isOffered(info) })
    }
    assertTrue(DeviceInfo.decode(deviceInfo(features = setOf(17))).canBeFound)
    assertFalse(DeviceInfo.decode(deviceInfo()).canBeFound)
  }

  @Test
  fun `a short answer has no functions`() {
    val info = DeviceInfo.decode(deviceInfo().copyOf(30))
    assertEquals("LDISCOVERY", info.name)
    assertFalse(info.canBeFound)
    assertFalse(ScheduleSetting.HRV.isOffered(info))
  }
}
