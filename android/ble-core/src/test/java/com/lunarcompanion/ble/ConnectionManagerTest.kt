package com.lunarcompanion.ble

import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE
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
import org.junit.Assert.assertFalse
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
  private val watchData = mutableListOf<ByteArray>()
  private var channelsClosed = 0
  private val writes = mutableListOf<Pair<String, ByteArray>>()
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

            override fun onWatchData(packet: ByteArray) {
              watchData += packet
            }

            override fun onWatchChannelClosed() {
              channelsClosed++
            }

            override fun onWrite(characteristicId: String, value: ByteArray) {
              writes += characteristicId to value
            }
          },
      )

  private val link
    get() = links.last()

  private val phases
    get() = states.map { it.phase }

  private fun connect(watch: Boolean = false) =
      manager.connect(
          { listener, patient -> FakeLink(listener, watch, patient).also(links::add) },
          "AA:BB",
          "Watch",
      )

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
  fun `slows down on a link that keeps dropping, but does not give up`() {
    connect()
    repeat(20) {
      becomeReady()
      link.listener.onLinkState(19, false)
      advance(manager.state.retryInMs!!)
    }
    assertEquals(21, links.size)
    becomeReady()
    link.listener.onLinkState(19, false)
    assertEquals(RECONNECTING, manager.state.phase)
    assertEquals(60_000L, manager.state.retryInMs)
  }

  @Test
  fun `waits for a watch that went out of reach`() {
    connect()
    becomeReady()
    advance(ConnectionManager.STABLE_AFTER_MS)
    link.listener.onLinkState(8, false)
    advance(1_000)
    assertFalse(link.waitsForDevice)
    advance(ConnectionManager.CONNECT_TIMEOUT_MS + 2_000)
    assertEquals(3, links.size)
    assertTrue(link.waitsForDevice)

    advance(8 * 60 * 60 * 1_000L)
    assertEquals(3, links.size)
    assertEquals(RECONNECTING, manager.state.phase)
    becomeReady()
    assertEquals(READY, manager.state.phase)
  }

  @Test
  fun `the user can stop waiting for a watch`() {
    connect()
    becomeReady()
    link.listener.onLinkState(8, false)
    advance(1_000 + ConnectionManager.CONNECT_TIMEOUT_MS + 2_000)
    manager.disconnect()
    assertEquals(DISCONNECTED, manager.state.phase)
    assertTrue(link.closed)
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

  @Test
  fun `opens the watch channel step by step`() {
    connect(watch = true)
    becomeReady()
    assertTrue(manager.state.hasWatchChannel)
    assertTrue(link.configured.isEmpty())

    var opened: Result<Unit>? = null
    manager.openChannel { opened = it }
    assertEquals(listOf(NotificationMode.NOTIFY), link.configured)
    link.listener.onNotificationConfigWritten(link.answerCccd, 0)
    advance(ConnectionManager.CHANNEL_PAUSE_MS - 1)
    assertNull(link.requestedMtu)
    advance(1)
    assertEquals(512, link.requestedMtu)
    assertNull(opened)
    link.listener.onMtuChanged(103, 0)

    assertTrue(opened!!.isSuccess)
    assertTrue(link.written.isEmpty())
    manager.send(ByteArray(250)) {}
    repeat(3) { link.listener.onCommandWritten(0) }
    assertEquals(listOf(100, 100, 50), link.written.map { it.size })
  }

  @Test
  fun `opens the watch channel even if packets stay small`() {
    connect(watch = true)
    becomeReady()
    var opened: Result<Unit>? = null
    manager.openChannel { opened = it }
    link.listener.onNotificationConfigWritten(link.answerCccd, 0)
    advance(ConnectionManager.CHANNEL_PAUSE_MS)
    link.listener.onMtuChanged(23, 6)

    assertTrue(opened!!.isSuccess)
    manager.send(ByteArray(21)) {}
    assertEquals(20, link.written.single().size)
  }

  @Test
  fun `sends messages whole and one after the other`() {
    connect(watch = true)
    becomeReady()
    val results = mutableListOf<Boolean>()
    manager.send(ByteArray(45) { 1 }) { results += it.isSuccess }
    manager.send(byteArrayOf(2)) { results += it.isSuccess }
    assertEquals(1, link.written.size)
    repeat(3) { link.listener.onCommandWritten(0) }
    assertEquals(listOf(true), results)
    link.listener.onCommandWritten(0)

    assertEquals(listOf(true, true), results)
    val sizeAndContent = link.written.map { it.size to it.toSet().single().toInt() }
    assertEquals(listOf(20 to 1, 20 to 1, 5 to 1, 1 to 2), sizeAndContent)
    assertEquals(link.written, writes.map { it.second })
    assertEquals(idOf(link.command), writes.map { it.first }.toSet().single())
  }

  @Test
  fun `a failed packet ends its message only`() {
    connect(watch = true)
    becomeReady()
    val results = mutableListOf<Boolean>()
    manager.send(ByteArray(45)) { results += it.isSuccess }
    manager.send(byteArrayOf(2)) { results += it.isSuccess }
    link.listener.onCommandWritten(133)
    link.listener.onCommandWritten(0)

    assertEquals(listOf(false, true), results)
    assertEquals(listOf(20, 1), link.written.map { it.size })
  }

  @Test
  fun `does not open the watch channel without notifications`() {
    connect(watch = true)
    becomeReady()
    var opened: Result<Unit>? = null
    manager.openChannel { opened = it }
    link.listener.onNotificationConfigWritten(link.answerCccd, 133)

    assertTrue(opened!!.isFailure)
    advance(ConnectionManager.CHANNEL_PAUSE_MS)
    assertNull(link.requestedMtu)
  }

  @Test
  fun `has no watch channel from the moment the user disconnects`() {
    connect(watch = true)
    becomeReady()
    manager.disconnect()
    assertEquals(DISCONNECTING, manager.state.phase)
    assertFalse(manager.state.hasWatchChannel)
  }

  @Test
  fun `a lost link ends the work on the watch channel`() {
    connect(watch = true)
    becomeReady()
    val results = mutableListOf<Boolean>()
    manager.openChannel { results += it.isSuccess }
    link.listener.onNotificationConfigWritten(link.answerCccd, 0)
    manager.send(byteArrayOf(1)) { results += it.isSuccess }
    // This happens during the pause.
    link.listener.onLinkState(8, false)

    assertEquals(listOf(false, false), results)
    assertFalse(manager.state.hasWatchChannel)
    advance(ConnectionManager.CHANNEL_PAUSE_MS)
    assertEquals(2, results.size)
    assertTrue(links.all { it.written.isEmpty() && it.requestedMtu == null })
  }

  @Test
  fun `a message survives a change of services`() {
    connect(watch = true)
    becomeReady()
    var sent: Result<Unit>? = null
    manager.send(ByteArray(30)) { sent = it }
    link.listener.onServicesChanged()
    assertFalse(manager.state.hasWatchChannel)
    repeat(2) { link.listener.onCommandWritten(0) }

    assertTrue(sent!!.isSuccess)
    link.listener.onServicesDiscovered(0)
    assertTrue(manager.state.hasWatchChannel)
  }

  @Test
  fun `tells watch data from other notifications`() {
    connect(watch = true)
    becomeReady()
    link.listener.onNotification(link.notifying, byteArrayOf(1))
    link.listener.onNotification(link.answer, byteArrayOf(2))

    assertEquals(2, notifications.size)
    assertEquals(listOf<Byte>(2), watchData.single().toList())
  }

  @Test
  fun `tells when the watch channel is no longer listened to`() {
    connect(watch = true)
    becomeReady()
    manager.subscribe(idOf(link.notifying)) {}
    link.listener.onNotificationConfigWritten(link.cccd, 0)
    manager.unsubscribe(idOf(link.notifying)) {}
    link.listener.onNotificationConfigWritten(link.cccd, 0)
    manager.subscribe(idOf(link.answer)) {}
    link.listener.onNotificationConfigWritten(link.answerCccd, 0)
    assertEquals(0, channelsClosed)

    manager.unsubscribe(idOf(link.answer)) {}
    link.listener.onNotificationConfigWritten(link.answerCccd, 0)
    assertEquals(1, channelsClosed)
  }

  @Test
  fun `sends nothing to other devices`() {
    connect()
    becomeReady()
    assertFalse(manager.state.hasWatchChannel)
    val missing = BleErrorCode.UNKNOWN_CHARACTERISTIC
    assertEquals(missing, code { manager.openChannel {} })
    assertEquals(missing, code { manager.send(byteArrayOf(1)) {} })
    assertTrue(link.configured.isEmpty() && link.written.isEmpty())
  }
}

private class FakeLink(
    val listener: GattLinkListener,
    watch: Boolean,
    override val waitsForDevice: Boolean,
) : GattLink {
  val readable = characteristic(1, BluetoothGattCharacteristic.PROPERTY_READ)
  val notifying = characteristic(2, BluetoothGattCharacteristic.PROPERTY_NOTIFY)
  val writeOnly = characteristic(3, BluetoothGattCharacteristic.PROPERTY_WRITE)
  val cccd =
      BluetoothGattDescriptor(CCCD_UUID, BluetoothGattDescriptor.PERMISSION_WRITE)
          .also(notifying::addDescriptor)
  val command = characteristic(WatchChannel.COMMAND_UUID, PROPERTY_WRITE_NO_RESPONSE)
  val answer = characteristic(WatchChannel.ANSWER_UUID, BluetoothGattCharacteristic.PROPERTY_NOTIFY)
  val answerCccd =
      BluetoothGattDescriptor(CCCD_UUID, BluetoothGattDescriptor.PERMISSION_WRITE)
          .also(answer::addDescriptor)
  var reads = 0
  var discoveries = 0
  var closed = false
  val configured = mutableListOf<NotificationMode>()
  var requestedMtu: Int? = null
  val written = mutableListOf<ByteArray>()

  override val services =
      listOfNotNull(
          service(UUID(0, 0), readable, notifying, writeOnly),
          if (watch) service(WatchChannel.SERVICE_UUID, command, answer) else null,
      )

  override fun discoverServices() = true.also { discoveries++ }

  override fun read(characteristic: BluetoothGattCharacteristic) = true.also { reads++ }

  override fun setLocalNotification(
      characteristic: BluetoothGattCharacteristic,
      enabled: Boolean,
  ) = true

  override fun writeNotificationConfig(cccd: BluetoothGattDescriptor, mode: NotificationMode) =
      configured.add(mode)

  override fun requestMtu(mtu: Int) = true.also { requestedMtu = mtu }

  override fun writeCommand(packet: ByteArray) = written.add(packet)

  override fun disconnect() = Unit

  override fun close() {
    closed = true
  }

  private fun characteristic(id: Long, properties: Int) = characteristic(UUID(0, id), properties)

  private fun characteristic(uuid: UUID, properties: Int) =
      BluetoothGattCharacteristic(uuid, properties, 0)

  private fun service(uuid: UUID, vararg characteristics: BluetoothGattCharacteristic) =
      BluetoothGattService(uuid, BluetoothGattService.SERVICE_TYPE_PRIMARY).apply {
        characteristics.forEach(::addCharacteristic)
      }
}
