package com.lunarcompanion.ble

import android.Manifest
import android.bluetooth.BluetoothGattCharacteristic
import java.util.UUID
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BookkeepingTest {
  private val service = UUID.fromString("0000180f-0000-1000-8000-00805f9b34fb")

  @Test
  fun `keeps name and services that a later advertisement omits`() {
    val devices = ScanAggregator()
    devices.add("AA", "Watch", -60, listOf(service), true, 1)
    devices.add("AA", null, -50, emptyList(), true, 2)

    val device = devices.drain().single()
    assertEquals("Watch", device.name)
    assertEquals(listOf(service), device.serviceUuids)
    assertEquals(-50, device.rssi)
    assertTrue(devices.drain().isEmpty())
  }

  @Test
  fun `drops the zero byte that ends some names`() {
    val devices = ScanAggregator()
    devices.add("AA", "Watch\u0000", -60, emptyList(), true, 1)
    devices.add("BB", "\u0000", -60, emptyList(), true, 1)
    assertEquals(listOf("Watch", null), devices.drain().map { it.name })
  }

  @Test
  fun `refuses a sixth scan within thirty seconds`() {
    val limiter = ScanStartLimiter()
    repeat(5) { assertEquals(0, limiter.tryStart(it * 1_000L)) }
    assertEquals(25_000, limiter.tryStart(5_000))
    assertEquals(0, limiter.tryStart(30_000))
  }

  @Test
  fun `backs off and gives up`() {
    val policy = RetryPolicy(maxAttempts = 6)
    assertEquals(
        listOf(1_000L, 2_000L, 4_000L, 8_000L, 16_000L, 30_000L),
        (1..6).map(policy::delayFor),
    )
    assertNull(policy.delayFor(7))
  }

  @Test
  fun `decodes characteristic properties`() {
    val bits =
        BluetoothGattCharacteristic.PROPERTY_READ or BluetoothGattCharacteristic.PROPERTY_NOTIFY
    assertEquals(listOf("read", "notify"), describeProperties(bits))
    assertTrue(describeProperties(0).isEmpty())
  }

  @Test
  fun `asks for location only on Android 11 and older`() {
    assertEquals(listOf(Manifest.permission.ACCESS_FINE_LOCATION), BlePermissions.required(30))
    assertEquals(
        listOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT),
        BlePermissions.required(31),
    )
  }
}
