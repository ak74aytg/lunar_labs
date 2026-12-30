package com.lunarcompanion.ble

import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattService
import android.os.Handler
import android.os.SystemClock
import java.util.UUID

/** Client Characteristic Configuration descriptor, assigned by the Bluetooth SIG. */
internal val CCCD_UUID: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")

/**
 * Keeps one user-selected device connected.
 *
 * Android runs a single GATT operation at a time and drops overlapping ones, so all operations go
 * through a queue. Everything here is confined to the BLE thread that [handler] belongs to.
 */
internal class ConnectionManager(
    private val handler: Handler,
    private val listener: Listener,
    private val firstConnectPolicy: RetryPolicy = RetryPolicy(maxAttempts = 2),
    private val reconnectPolicy: RetryPolicy =
        // A watch comes back whenever its owner does, so only the user ends this.
        RetryPolicy(maxAttempts = Int.MAX_VALUE, maxDelayMs = 60_000),
) {
  interface Listener {
    fun onConnectionState(state: ConnectionState)

    fun onSubscriptionChange(change: SubscriptionChange)

    fun onNotification(characteristicId: String, value: ByteArray)

    /** A packet that arrived on the [WatchChannel]. Also reported as a notification. */
    fun onWatchData(packet: ByteArray)

    /** Notifications of the [WatchChannel] were stopped, so nothing more arrives on it. */
    fun onWatchChannelClosed()

    /** A packet that was handed to Android for sending. */
    fun onWrite(characteristicId: String, value: ByteArray)
  }

  private class Target(val connector: GattConnector, val address: String, val name: String?) {
    var wasReady = false
    var attempt = 0
    /** Subscriptions the user approved, restored after a reconnection. */
    val subscriptions = LinkedHashSet<String>()
  }

  private sealed interface Operation {
    data object Discover : Operation

    class Read(
        val characteristic: BluetoothGattCharacteristic,
        val done: (Result<ByteArray>) -> Unit,
    ) : Operation

    class Configure(
        val characteristic: BluetoothGattCharacteristic,
        val cccd: BluetoothGattDescriptor,
        val mode: NotificationMode,
        val done: (Result<Unit>) -> Unit,
    ) : Operation

    /** Leaves the device alone for a moment. */
    class Pause(val done: (Result<Unit>) -> Unit) : Operation

    class RequestMtu(val done: (Result<Unit>) -> Unit) : Operation

    /** One message, so that nothing else can get in between its packets. */
    class Send(
        val characteristicId: String,
        val message: ByteArray,
        val done: (Result<Unit>) -> Unit,
    ) : Operation {
      var sent = 0
    }
  }

  private var target: Target? = null
  private var session: Session? = null
  private var bluetoothOn = true

  var state = ConnectionState(ConnectionPhase.DISCONNECTED)
    private set

  private val retry = Runnable { target?.let(::openLink) }

  fun connect(connector: GattConnector, address: String, name: String?) {
    if (target != null) {
      throw BleException(BleErrorCode.ALREADY_CONNECTED, "Disconnect the current device first")
    }
    bluetoothOn = true
    openLink(Target(connector, address, name).also { target = it })
  }

  fun disconnect() {
    val target = target ?: return
    val session = session
    if (session == null || !session.connected) {
      finish(null)
      return
    }
    if (state.phase == ConnectionPhase.DISCONNECTING) return
    publish(target, ConnectionPhase.DISCONNECTING)
    session.beginDisconnect()
  }

  /** Releases the link without notifying anyone. */
  fun shutdown() {
    handler.removeCallbacks(retry)
    session?.release(lost("The app closed the connection"))
    session = null
    target = null
    state = ConnectionState(ConnectionPhase.DISCONNECTED)
  }

  fun onBluetoothStateChanged(on: Boolean) {
    bluetoothOn = on
    val target = target ?: return
    if (on) {
      if (state.phase == ConnectionPhase.WAITING_FOR_BLUETOOTH) {
        target.attempt = 0
        openLink(target)
      }
      return
    }
    val error = BleException(BleErrorCode.BLUETOOTH_OFF, "Bluetooth was turned off")
    val current = session
    if (current != null) {
      current.lose(error)
    } else if (state.phase != ConnectionPhase.WAITING_FOR_BLUETOOTH) {
      handler.removeCallbacks(retry)
      publish(target, ConnectionPhase.WAITING_FOR_BLUETOOTH, error = error)
    }
  }

  fun services(): List<ServiceInfo> {
    val subscriptions = target?.subscriptions.orEmpty()
    return readySession().link!!.services.map { service ->
      ServiceInfo(
          id = service.handle(),
          uuid = service.uuid,
          primary = service.type == BluetoothGattService.SERVICE_TYPE_PRIMARY,
          characteristics =
              service.characteristics.map {
                val id = it.handle()
                CharacteristicInfo(
                    id = id,
                    uuid = it.uuid,
                    properties = describeProperties(it.properties),
                    readable = it.has(BluetoothGattCharacteristic.PROPERTY_READ),
                    subscribable =
                        it.notificationMode() != null && it.getDescriptor(CCCD_UUID) != null,
                    subscribed = id in subscriptions,
                    descriptorUuids = it.descriptors.map { d -> d.uuid },
                )
              },
      )
    }
  }

  fun read(characteristicId: String, done: (Result<ByteArray>) -> Unit) {
    val session = readySession()
    val characteristic = session.find(characteristicId)
    if (!characteristic.has(BluetoothGattCharacteristic.PROPERTY_READ)) {
      throw BleException(
          BleErrorCode.NOT_READABLE,
          "The device does not declare this characteristic readable",
      )
    }
    session.enqueue(Operation.Read(characteristic, done))
  }

  fun subscribe(characteristicId: String, done: (Result<Unit>) -> Unit) {
    val session = readySession()
    val target = target!!
    session.configure(characteristicId, enable = true) { result ->
      if (result.isSuccess) {
        target.subscriptions += characteristicId
        listener.onSubscriptionChange(SubscriptionChange(characteristicId, true))
      }
      done(result)
    }
  }

  fun unsubscribe(characteristicId: String, done: (Result<Unit>) -> Unit) {
    val session = readySession()
    val target = target!!
    session.configure(characteristicId, enable = false) { result ->
      // Even if the device did not confirm, the phone stopped listening and will not resubscribe.
      dropSubscription(target, characteristicId)
      done(result)
    }
  }

  /**
   * Listens to the watch's data channel and agrees on a packet size. The order and the pause are
   * the ones of boAt Crest.
   */
  fun openChannel(done: (Result<Unit>) -> Unit) {
    val session = readySession()
    subscribe(session.requireChannel().answer.handle()) { subscribed ->
      if (subscribed.isSuccess) session.prepareChannel(done) else done(subscribed)
    }
  }

  /** Sends one message on the watch's data channel, in as many packets as it needs. */
  fun send(message: ByteArray, done: (Result<Unit>) -> Unit) {
    val session = readySession()
    session.enqueue(Operation.Send(session.requireChannel().command.handle(), message, done))
  }

  private fun dropSubscription(target: Target, id: String, error: BleException? = null) {
    target.subscriptions -= id
    listener.onSubscriptionChange(SubscriptionChange(id, false, error))
    if (id == session?.channel?.answer?.handle()) listener.onWatchChannelClosed()
  }

  private fun openLink(target: Target) {
    handler.removeCallbacks(retry)
    publish(
        target,
        if (target.wasReady) ConnectionPhase.RECONNECTING else ConnectionPhase.CONNECTING,
    )
    Session(target).also { session = it }.open()
  }

  private fun publish(
      target: Target,
      phase: ConnectionPhase,
      retryInMs: Long? = null,
      error: BleException? = null,
  ) {
    state =
        ConnectionState(
            phase,
            target.address,
            target.name,
            target.attempt,
            retryInMs,
            error,
            hasWatchChannel = phase == ConnectionPhase.READY && session?.channel != null,
        )
    listener.onConnectionState(state)
  }

  private fun finish(error: BleException?) {
    val target = target ?: return
    handler.removeCallbacks(retry)
    // Cleared before callbacks run, so that they see a consistent, disconnected manager.
    val ended = session
    session = null
    this.target = null
    ended?.release(error ?: lost("Disconnected"))
    publish(target, ConnectionPhase.DISCONNECTED, error = error)
  }

  private fun onLinkLost(target: Target, upForMs: Long?, error: BleException) {
    if (!bluetoothOn) {
      publish(target, ConnectionPhase.WAITING_FOR_BLUETOOTH, error = error)
      return
    }
    // A link that drops right after connecting must not reset the backoff, or it would retry
    // forever.
    if (upForMs != null && upForMs >= STABLE_AFTER_MS) target.attempt = 0
    target.attempt++
    val policy = if (target.wasReady) reconnectPolicy else firstConnectPolicy
    val delay = policy.delayFor(target.attempt)
    if (delay == null) {
      finish(error)
      return
    }
    publish(
        target,
        if (target.wasReady) ConnectionPhase.RECONNECTING else ConnectionPhase.CONNECTING,
        retryInMs = delay,
        error = error,
    )
    handler.postDelayed(retry, delay)
  }

  private fun readySession(): Session {
    val session = session
    if (session == null || state.phase != ConnectionPhase.READY) {
      throw BleException(BleErrorCode.NOT_CONNECTED, "The device is not connected")
    }
    return session
  }

  private fun lost(message: String) = BleException(BleErrorCode.CONNECTION_LOST, message)

  /** One physical link. A reconnection creates a new one, so late callbacks can be ignored. */
  private inner class Session(private val target: Target) : GattLinkListener {
    var link: GattLink? = null
      private set

    var connected = false
      private set

    /** Set once the services are known. */
    var channel: WatchChannel? = null
      private set

    private var mtu = DEFAULT_MTU
    private var readyAtMs: Long? = null
    private var disconnecting = false
    private val queue = ArrayDeque<Operation>()
    private var current: Operation? = null

    private val connectTimeout = Runnable {
      lose(BleException(BleErrorCode.TIMEOUT, "The device did not answer"))
    }
    // Android offers no way to cancel an operation, so the link has to be replaced.
    private val operationTimeout = Runnable {
      lose(BleException(BleErrorCode.TIMEOUT, "The device stopped responding"))
    }
    private val disconnectTimeout = Runnable { finish(null) }
    private val pauseEnd = Runnable {
      (current as? Operation.Pause)?.let { complete(it, Result.success(ByteArray(0))) }
    }

    private val isCurrent
      get() = session === this

    fun open() {
      handler.postDelayed(connectTimeout, CONNECT_TIMEOUT_MS)
      // The first reconnection is a direct one, which is faster if the watch is still near.
      val patient = target.wasReady && target.attempt > 1
      val opened = target.connector.open(this, patient)
      if (opened == null) {
        lose(BleException(BleErrorCode.CONNECTION_FAILED, "Android refused the connection"))
      } else {
        link = opened
        if (opened.waitsForDevice) handler.removeCallbacks(connectTimeout)
      }
    }

    fun beginDisconnect() {
      disconnecting = true
      failOperations(lost("Disconnected"))
      handler.postDelayed(disconnectTimeout, DISCONNECT_TIMEOUT_MS)
      link?.disconnect()
    }

    fun lose(error: BleException) {
      if (!isCurrent) return
      if (disconnecting) {
        finish(null)
        return
      }
      session = null
      val upForMs = readyAtMs?.let { SystemClock.elapsedRealtime() - it }
      onLinkLost(target, upForMs, error)
      release(error)
    }

    fun release(error: BleException) {
      handler.removeCallbacks(connectTimeout)
      handler.removeCallbacks(operationTimeout)
      handler.removeCallbacks(disconnectTimeout)
      link?.close()
      failOperations(error)
    }

    fun find(characteristicId: String): BluetoothGattCharacteristic =
        findOrNull(characteristicId)
            ?: throw BleException(
                BleErrorCode.UNKNOWN_CHARACTERISTIC,
                "The device no longer offers this characteristic",
            )

    private fun findOrNull(characteristicId: String) =
        link!!.services.firstNotNullOfOrNull { service ->
          service.characteristics.firstOrNull { it.handle() == characteristicId }
        }

    fun configure(characteristicId: String, enable: Boolean, done: (Result<Unit>) -> Unit) {
      val characteristic = find(characteristicId)
      val mode = characteristic.notificationMode()
      val cccd = characteristic.getDescriptor(CCCD_UUID)
      if (mode == null || cccd == null) {
        throw BleException(
            BleErrorCode.NOT_SUBSCRIBABLE,
            "The device does not offer notifications for this characteristic",
        )
      }
      enqueue(
          Operation.Configure(
              characteristic,
              cccd,
              if (enable) mode else NotificationMode.OFF,
              done,
          )
      )
    }

    fun requireChannel(): WatchChannel =
        channel
            ?: throw BleException(
                BleErrorCode.UNKNOWN_CHARACTERISTIC,
                "The device does not have the watch's data channel",
            )

    fun prepareChannel(done: (Result<Unit>) -> Unit) =
        enqueue(
            Operation.Pause { paused ->
              if (paused.isFailure) {
                done(paused)
              } else {
                enqueue(
                    Operation.RequestMtu { agreed ->
                      // Smaller packets work as well, as long as the link is up.
                      done(if (isCurrent && !disconnecting) Result.success(Unit) else agreed)
                    }
                )
              }
            }
        )

    fun enqueue(operation: Operation) {
      queue.addLast(operation)
      runNext()
    }

    private fun runNext() {
      if (current != null || !isCurrent || disconnecting) return
      val operation = queue.removeFirstOrNull() ?: return
      current = operation
      handler.postDelayed(operationTimeout, OPERATION_TIMEOUT_MS)
      val link = link!!
      val started =
          when (operation) {
            Operation.Discover -> link.discoverServices()
            is Operation.Read -> link.read(operation.characteristic)
            is Operation.Configure ->
                link.setLocalNotification(
                    operation.characteristic,
                    operation.mode != NotificationMode.OFF,
                ) && link.writeNotificationConfig(operation.cccd, operation.mode)
            is Operation.Pause -> handler.postDelayed(pauseEnd, CHANNEL_PAUSE_MS)
            is Operation.RequestMtu -> link.requestMtu(PREFERRED_MTU)
            is Operation.Send -> sendPacket(operation)
          }
      if (!started) complete(operation, Result.failure(notStarted()))
    }

    private fun sendPacket(operation: Operation.Send): Boolean {
      val end = minOf(operation.sent + mtu - ATT_HEADER_SIZE, operation.message.size)
      val packet = operation.message.copyOfRange(operation.sent, end)
      if (!link!!.writeCommand(packet)) return false
      operation.sent = end
      listener.onWrite(operation.characteristicId, packet)
      return true
    }

    private fun complete(operation: Operation, result: Result<ByteArray>) {
      handler.removeCallbacks(operationTimeout)
      current = null
      report(operation, result)
      runNext()
    }

    private fun report(operation: Operation, result: Result<ByteArray>) {
      when (operation) {
        Operation.Discover ->
            result.fold({ becomeReady() }, { lose(it as BleException) })
        is Operation.Read -> operation.done(result)
        is Operation.Configure -> {
          if (result.isFailure && operation.mode != NotificationMode.OFF && isCurrent) {
            link?.setLocalNotification(operation.characteristic, false)
          }
          operation.done(result.map {})
        }
        is Operation.Pause -> operation.done(result.map {})
        is Operation.RequestMtu -> operation.done(result.map {})
        is Operation.Send -> operation.done(result.map {})
      }
    }

    private fun failOperations(error: BleException) {
      handler.removeCallbacks(operationTimeout)
      handler.removeCallbacks(pauseEnd)
      val pending = listOfNotNull(current) + queue
      current = null
      queue.clear()
      pending.filter { it != Operation.Discover }.forEach { report(it, Result.failure(error)) }
    }

    private fun discover() {
      channel = null
      publish(target, ConnectionPhase.DISCOVERING_SERVICES)
      enqueue(Operation.Discover)
    }

    private fun becomeReady() {
      target.wasReady = true
      channel = WatchChannel.find(link!!.services)
      if (readyAtMs == null) readyAtMs = SystemClock.elapsedRealtime()
      publish(target, ConnectionPhase.READY)
      restoreSubscriptions()
    }

    private fun restoreSubscriptions() {
      for (id in target.subscriptions.toList()) {
        try {
          configure(id, enable = true) { result ->
            val error = result.exceptionOrNull() as BleException?
            // If the link itself went down, the next connection tries again.
            if (error != null && isCurrent) dropSubscription(target, id, error)
          }
        } catch (e: BleException) {
          dropSubscription(target, id, e)
        }
      }
    }

    override fun onLinkState(status: Int, connected: Boolean) {
      if (!isCurrent) return
      if (connected && status == BluetoothGatt.GATT_SUCCESS) {
        handler.removeCallbacks(connectTimeout)
        this.connected = true
        discover()
        return
      }
      val code =
          if (this.connected) BleErrorCode.CONNECTION_LOST else BleErrorCode.CONNECTION_FAILED
      val message = if (this.connected) "Connection lost" else "Could not connect"
      val detail = if (status == BluetoothGatt.GATT_SUCCESS) "" else ": ${describeGattStatus(status)}"
      lose(BleException(code, message + detail))
    }

    override fun onServicesDiscovered(status: Int) {
      if (!isCurrent || current != Operation.Discover) return
      complete(Operation.Discover, resultOf(status, ByteArray(0)))
    }

    override fun onServicesChanged() {
      if (!isCurrent || disconnecting || state.phase != ConnectionPhase.READY) return
      // Queued operations refer to characteristics that may no longer exist.
      val stale = queue.toList()
      queue.clear()
      discover()
      val error = BleException(BleErrorCode.GATT_ERROR, "The device changed its services")
      stale.forEach { report(it, Result.failure(error)) }
    }

    override fun onRead(
        characteristic: BluetoothGattCharacteristic,
        value: ByteArray,
        status: Int,
    ) {
      val operation = current as? Operation.Read ?: return
      if (!isCurrent || operation.characteristic.handle() != characteristic.handle()) return
      complete(operation, resultOf(status, value))
    }

    override fun onNotification(characteristic: BluetoothGattCharacteristic, value: ByteArray) {
      if (!isCurrent) return
      val id = characteristic.handle()
      listener.onNotification(id, value)
      if (id == channel?.answer?.handle()) listener.onWatchData(value)
    }

    override fun onNotificationConfigWritten(cccd: BluetoothGattDescriptor, status: Int) {
      val operation = current as? Operation.Configure ?: return
      if (!isCurrent || operation.characteristic.handle() != cccd.characteristic.handle()) return
      complete(operation, resultOf(status, ByteArray(0)))
    }

    override fun onMtuChanged(mtu: Int, status: Int) {
      // The device can start this as well.
      if (status == BluetoothGatt.GATT_SUCCESS) this.mtu = mtu
      val operation = current as? Operation.RequestMtu ?: return
      if (isCurrent) complete(operation, resultOf(status, ByteArray(0)))
    }

    override fun onCommandWritten(status: Int) {
      val operation = current as? Operation.Send ?: return
      if (!isCurrent) return
      if (status != BluetoothGatt.GATT_SUCCESS || operation.sent == operation.message.size) {
        complete(operation, resultOf(status, ByteArray(0)))
      } else if (!sendPacket(operation)) {
        complete(operation, Result.failure(notStarted()))
      }
    }

    private fun notStarted() =
        BleException(BleErrorCode.GATT_ERROR, "Android could not start the operation")

    private fun resultOf(status: Int, value: ByteArray): Result<ByteArray> =
        if (status == BluetoothGatt.GATT_SUCCESS) Result.success(value)
        else
            Result.failure(BleException(BleErrorCode.GATT_ERROR, describeGattStatus(status)))
  }

  internal companion object {
    const val CONNECT_TIMEOUT_MS = 35_000L
    // Long enough for the user to answer a pairing request raised by a protected read.
    const val OPERATION_TIMEOUT_MS = 35_000L
    const val DISCONNECT_TIMEOUT_MS = 3_000L
    const val STABLE_AFTER_MS = 30_000L
    const val CHANNEL_PAUSE_MS = 1_000L
    const val PREFERRED_MTU = 512
    /** What every Bluetooth Low Energy device supports. */
    const val DEFAULT_MTU = 23
    /** Bytes of every packet that are not payload. */
    const val ATT_HEADER_SIZE = 3
  }
}

private fun BluetoothGattCharacteristic.has(property: Int) = properties and property != 0

private fun BluetoothGattCharacteristic.notificationMode(): NotificationMode? =
    when {
      has(BluetoothGattCharacteristic.PROPERTY_NOTIFY) -> NotificationMode.NOTIFY
      has(BluetoothGattCharacteristic.PROPERTY_INDICATE) -> NotificationMode.INDICATE
      else -> null
    }

private fun BluetoothGattService.handle() = "$uuid#$instanceId"

private fun BluetoothGattCharacteristic.handle() = "${service.handle()}/$uuid#$instanceId"
