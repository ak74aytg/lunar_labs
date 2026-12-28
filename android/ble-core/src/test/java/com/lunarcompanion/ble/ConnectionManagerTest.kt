package com.lunarcompanion.ble

import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattService
import android.os.Handler
import android.os.Looper
import com.lunarcompanion.ble.ConnectionPhase.CONNECTING
import com.lunarcompanion.ble.ConnectionPhase.DISCONNECTED
import com.lunarcompanion.ble.ConnectionPhase.DISCONNECTING
import com.lunarcompanion.ble.ConnectionPhase.DISCOVERING_SERVICES
import com.lunarcompanion.ble.ConnectionPhase.READY
import com.lunarcompanion.ble.ConnectionPhase.RECONNECTING
import com.lunarcompanion.ble.ConnectionPhase.WAITING_FOR_BLUETOOTH
import java.time.Duration
import java.util.UUID
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], manifest = Config.NONE)
class ConnectionManagerTest {
  private val states = mutableListOf<ConnectionState>()
  private val changes = mutableListOf<SubscriptionChange>()
  private val notifications = mutableListOf<Pair<String, ByteArray>>()
  private val links = mutableListOf<FakeLink>()

  private val manager =
      ConnectionManager(
          Handler(Looper.getMainLooper()),
          object : ConnectionManager.Listener {
            override fun onConnectionState(state: ConnectionState) {
              states += state
            }

            override fun onSubscriptionChange(change: SubscriptionChange) {
              changes += change
            }

            override fun onNotification(characteristicId: String, value: ByteArray) {
              notifications += characteristicId to value
            }
          },
      )

  private val link
    get() = links.last()

  private val phases
    get() = states.map { it.phase }

  private fun connect() =
      manager.connect({ FakeLink(it).also(links::add) }, "AA:BB", "Watch")

  private fun becomeReady() {
    link.listener.onLinkState(0, true)
    link.listener.onServicesDiscovered(0)
  }

  private fun advance(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

  private fun idOf(characteristic: BluetoothGattCharacteristic) =
      manager.services().flatMap { it.characteristics }.first { it.uuid == characteristic.uuid }.id

  private fun code(block: () -> Unit) = assertThrows(BleException::class.java, block).code

  @Test
  fun `connects and lists characteristics`() {
    connect()
    becomeReady()

    assertEquals(listOf(CONNECTING, DISCOVERING_SERVICES, READY), phases)
    val found = manager.services().single().characteristics
    assertEquals(listOf(true, false, false), found.map { it.readable })
    assertEquals(listOf(false, true, false), found.map { it.subscribable })
  }

  @Test
  fun `runs one operation at a time`() {
    connect()
    becomeReady()
    val id = idOf(link.readable)
    val results = mutableListOf<List<Byte>>()
    manager.read(id) { results += it.getOrThrow().toList() }
    manager.read(id) { results += it.getOrThrow().toList() }

    assertEquals(1, link.reads)
    link.listener.onRead(link.readable, byteArrayOf(1), 0)
    assertEquals(2, link.reads)
    link.listener.onRead(link.readable, byteArrayOf(2), 0)
    assertEquals(listOf(listOf<Byte>(1), listOf<Byte>(2)), results)
  }

  @Test
  fun `never touches a characteristic without the matching property`() {
    connect()
    becomeReady()
    val writeOnly = idOf(link.writeOnly)

    assertEquals(BleErrorCode.NOT_READABLE, code { manager.read(writeOnly) {} })
    assertEquals(BleErrorCode.NOT_SUBSCRIBABLE, code { manager.subscribe(writeOnly) {} })
    assertEquals(0, link.reads)
    assertTrue(link.configured.isEmpty())
  }

  @Test
  fun `reports a refused read and stays connected`() {
    connect()
    becomeReady()
    var error: Throwable? = null
    manager.read(idOf(link.readable)) { error = it.exceptionOrNull() }
    link.listener.onRead(link.readable, ByteArray(0), 5)

    assertEquals("the device requires pairing (GATT status 5)", error?.message)
    assertEquals(READY, manager.state.phase)
  }

  @Test
  fun `restores approved subscriptions after a reconnection`() {
    connect()
    becomeReady()
    val id = idOf(link.notifying)
    var subscribed = false
    manager.subscribe(id) { subscribed = it.isSuccess }
    assertEquals(listOf(NotificationMode.NOTIFY), link.configured)
    link.listener.onNotificationConfigWritten(link.cccd, 0)
    assertTrue(subscribed)

    val first = link
    first.listener.onLinkState(19, false)
    assertTrue(first.closed)
    assertEquals(RECONNECTING, manager.state.phase)
    assertEquals(1_000L, manager.state.retryInMs)

    advance(1_000)
    assertEquals(2, links.size)
    becomeReady()
    assertEquals(listOf(NotificationMode.NOTIFY), link.configured)
    link.listener.onNotification(link.notifying, byteArrayOf(7))
    // Late data from the replaced link is dropped.
    first.listener.onNotification(first.notifying, byteArrayOf(8))
    assertEquals(listOf<Byte>(7), notifications.single().second.toList())
  }

  @Test
  fun `does not subscribe by itself or after unsubscribing`() {
    connect()
    becomeReady()
    assertTrue(link.configured.isEmpty())
    val id = idOf(link.notifying)
    manager.subscribe(id) {}
    link.listener.onNotificationConfigWritten(link.cccd, 0)
    manager.unsubscribe(id) {}
    link.listener.onNotificationConfigWritten(link.cccd, 0)
    assertEquals(listOf(true, false), changes.map { it.subscribed })

    link.listener.onLinkState(8, false)
    advance(1_000)
    becomeReady()
    assertTrue(link.configured.isEmpty())
  }

  @Test
  fun `gives up on a device that never answers`() {
    connect()
    advance(35_000 + 1_000 + 35_000 + 2_000 + 35_000)

    assertEquals(3, links.size)
    assertTrue(links.all { it.closed })
    assertEquals(DISCONNECTED, manager.state.phase)
    assertEquals(BleErrorCode.TIMEOUT, manager.state.error?.code)
  }

  @Test
  fun `gives up on a link that keeps dropping`() {
    connect()
    repeat(20) {
      if (manager.state.phase == DISCONNECTED) return@repeat
      becomeReady()
      link.listener.onLinkState(19, false)
      advance(30_000)
    }
    assertEquals(DISCONNECTED, manager.state.phase)
    assertEquals(9, links.size)
  }

  @Test
  fun `a stable connection resets the backoff`() {
    connect()
    repeat(12) {
      becomeReady()
      advance(ConnectionManager.STABLE_AFTER_MS)
      link.listener.onLinkState(8, false)
      assertEquals(1, manager.state.attempt)
      advance(1_000)
    }
  }

  @Test
  fun `replaces the link when an operation hangs`() {
    connect()
    becomeReady()
    var error: Throwable? = null
    manager.read(idOf(link.readable)) { error = it.exceptionOrNull() }
    advance(ConnectionManager.OPERATION_TIMEOUT_MS)

    assertEquals(BleErrorCode.TIMEOUT, (error as BleException).code)
    assertTrue(links.first().closed)
    assertEquals(RECONNECTING, manager.state.phase)
  }

  @Test
  fun `user disconnect fails pending work and does not reconnect`() {
    connect()
    becomeReady()
    var error: Throwable? = null
    manager.read(idOf(link.readable)) { error = it.exceptionOrNull() }
    manager.disconnect()
    assertEquals(DISCONNECTING, manager.state.phase)
    assertEquals(BleErrorCode.CONNECTION_LOST, (error as BleException).code)

    link.listener.onLinkState(0, false)
    advance(120_000)
    assertEquals(DISCONNECTED, manager.state.phase)
    assertNull(manager.state.error)
    assertEquals(1, links.size)
    assertTrue(link.closed)
    connect()
  }

  @Test
  fun `disconnect finishes even if Android never confirms`() {
    connect()
    becomeReady()
    manager.disconnect()
    advance(ConnectionManager.DISCONNECT_TIMEOUT_MS)
    assertEquals(DISCONNECTED, manager.state.phase)
    assertTrue(link.closed)
  }

  @Test
  fun `cancels a waiting retry`() {
    connect()
    link.listener.onLinkState(133, false)
    manager.disconnect()
    advance(60_000)
    assertEquals(DISCONNECTED, manager.state.phase)
    assertEquals(1, links.size)
  }

  @Test
  fun `waits for Bluetooth and then reconnects`() {
    connect()
    becomeReady()
    // The link may report its loss before the adapter does.
    link.listener.onLinkState(22, false)
    manager.onBluetoothStateChanged(false)
    advance(120_000)
    assertEquals(WAITING_FOR_BLUETOOTH, manager.state.phase)
    assertEquals(1, links.size)

    manager.onBluetoothStateChanged(true)
    becomeReady()
    assertEquals(READY, manager.state.phase)
  }

  @Test
  fun `rediscovers when the device changes its services`() {
    connect()
    becomeReady()
    link.listener.onServicesChanged()
    assertEquals(DISCOVERING_SERVICES, manager.state.phase)
    assertEquals(BleErrorCode.NOT_CONNECTED, code { manager.services() })
    link.listener.onServicesDiscovered(0)
    assertEquals(READY, manager.state.phase)
    assertEquals(2, link.discoveries)
  }

  @Test
  fun `refuses a second device while connected`() {
    connect()
    assertEquals(BleErrorCode.ALREADY_CONNECTED, code { connect() })
  }
}

private class FakeLink(val listener: GattLinkListener) : GattLink {
  val readable = characteristic(1, BluetoothGattCharacteristic.PROPERTY_READ)
  val notifying = characteristic(2, BluetoothGattCharacteristic.PROPERTY_NOTIFY)
  val writeOnly = characteristic(3, BluetoothGattCharacteristic.PROPERTY_WRITE)
  val cccd =
      BluetoothGattDescriptor(CCCD_UUID, BluetoothGattDescriptor.PERMISSION_WRITE)
          .also(notifying::addDescriptor)
  var reads = 0
  var discoveries = 0
  var closed = false
  val configured = mutableListOf<NotificationMode>()

  override val services =
      listOf(
          BluetoothGattService(UUID(0, 0), BluetoothGattService.SERVICE_TYPE_PRIMARY).apply {
            addCharacteristic(readable)
            addCharacteristic(notifying)
            addCharacteristic(writeOnly)
          }
      )

  override fun discoverServices() = true.also { discoveries++ }

  override fun read(characteristic: BluetoothGattCharacteristic) = true.also { reads++ }

  override fun setLocalNotification(
      characteristic: BluetoothGattCharacteristic,
      enabled: Boolean,
  ) = true

  override fun writeNotificationConfig(cccd: BluetoothGattDescriptor, mode: NotificationMode) =
      configured.add(mode)

  override fun disconnect() = Unit

  override fun close() {
    closed = true
  }

  private fun characteristic(id: Long, properties: Int) =
      BluetoothGattCharacteristic(UUID(0, id), properties, 0)
}
