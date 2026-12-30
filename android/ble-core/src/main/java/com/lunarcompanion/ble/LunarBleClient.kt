package com.lunarcompanion.ble

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.location.LocationManager
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat

/**
 * Entry point of the BLE library. Safe to call from any thread; results and events arrive on the
 * BLE thread. Knows nothing about React Native.
 */
class LunarBleClient(context: Context, private val events: BleEventListener) {
  private val context = context.applicationContext
  private val adapter: BluetoothAdapter? =
      context
          .getSystemService(BluetoothManager::class.java)
          ?.adapter
          ?.takeIf { context.packageManager.hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE) }

  private val thread = HandlerThread("lunar-ble").apply { start() }
  private val handler = Handler(thread.looper)
  private val scanner = adapter?.let { BleScanner(it, handler, events) }
  private val connection =
      ConnectionManager(
          handler,
          object : ConnectionManager.Listener {
            override fun onConnectionState(state: ConnectionState) =
                events.onConnectionState(state)

            override fun onSubscriptionChange(change: SubscriptionChange) =
                events.onSubscriptionChange(change)

            override fun onNotification(characteristicId: String, value: ByteArray) =
                events.onNotification(characteristicId, value, System.currentTimeMillis())

            override fun onWatchData(packet: ByteArray) = events.onWatchData(packet)

            override fun onWatchChannelClosed() = events.onWatchChannelClosed()

            override fun onWrite(characteristicId: String, value: ByteArray) =
                events.onWrite(characteristicId, value)
          },
      )

  private var connector: AndroidGattConnector? = null

  private val adapterReceiver =
      object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
          val state = intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, BluetoothAdapter.ERROR)
          when (state) {
            BluetoothAdapter.STATE_ON -> connection.onBluetoothStateChanged(true)
            BluetoothAdapter.STATE_TURNING_OFF,
            BluetoothAdapter.STATE_OFF -> {
              scanner?.stop(ScanStopReason.BLUETOOTH_OFF)
              scanner?.forgetDevices()
              connector?.mustRediscover = true
              connection.onBluetoothStateChanged(false)
            }
          }
          events.onAdapterStatus(adapterStatus())
        }
      }

  init {
    // The Bluetooth stack does not run as the system user, so a non-exported receiver could miss
    // its broadcasts. The action is protected: other apps cannot send it.
    ContextCompat.registerReceiver(
        this.context,
        adapterReceiver,
        IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED),
        null,
        handler,
        ContextCompat.RECEIVER_EXPORTED,
    )
  }

  fun adapterStatus() =
      AdapterStatus(
          supported = adapter != null,
          enabled = adapter?.isEnabled == true,
          permissionsGranted = BlePermissions.granted(context),
          locationServicesBlocking = locationServicesBlocking(),
      )

  fun startScan(done: (Result<Unit>) -> Unit) =
      run(done) {
        requireUsable()
        requireLocation()
        scanner!!.start()
      }

  fun stopScan(done: (Result<Unit>) -> Unit) = run(done) { scanner?.stop(ScanStopReason.USER) }

  /**
   * Connects to a device found by the latest scan, or to a [known] one from an earlier time, which
   * is then looked for first.
   */
  @SuppressLint("MissingPermission")
  fun connect(address: String, known: KnownDevice?, done: (Result<Unit>) -> Unit) =
      run(done) {
        requireUsable()
        val found = scanner!!.find(address)
        if (found == null && known == null) {
          throw BleException(
              BleErrorCode.UNKNOWN_DEVICE,
              "Scan for the device again before connecting",
          )
        }
        val device = found?.first ?: adapter!!.getRemoteDevice(address)
        // Android remembers the address type of bonded devices.
        val mustRediscover = found == null && device.bondState != BluetoothDevice.BOND_BONDED
        if (mustRediscover) requireLocation()
        // Scanning at the same time makes connecting unreliable.
        scanner.stop(ScanStopReason.CONNECTING)
        val connector = AndroidGattConnector(context, adapter!!, device, handler, mustRediscover)
        connection.connect(connector, address, found?.second?.name ?: known?.name)
        this.connector = connector
      }

  fun disconnect(done: (Result<Unit>) -> Unit) = run(done) { connection.disconnect() }

  fun connectionState(done: (Result<ConnectionState>) -> Unit) = run(done) { connection.state }

  fun services(done: (Result<List<ServiceInfo>>) -> Unit) = run(done) { connection.services() }

  fun read(characteristicId: String, done: (Result<ByteArray>) -> Unit) =
      start(done) { connection.read(characteristicId, done) }

  fun subscribe(characteristicId: String, done: (Result<Unit>) -> Unit) =
      start(done) { connection.subscribe(characteristicId, done) }

  fun unsubscribe(characteristicId: String, done: (Result<Unit>) -> Unit) =
      start(done) { connection.unsubscribe(characteristicId, done) }

  /** Starts listening to the watch's data channel and agrees on a packet size. */
  fun openChannel(done: (Result<Unit>) -> Unit) = start(done) { connection.openChannel(done) }

  /** Sends one message on the watch's data channel. */
  fun send(message: ByteArray, done: (Result<Unit>) -> Unit) =
      start(done) { connection.send(message, done) }

  /** Runs [task] on the BLE thread. Returns false if the client is closed. */
  fun schedule(task: Runnable, delayMs: Long = 0) = handler.postDelayed(task, delayMs)

  fun cancel(task: Runnable) = handler.removeCallbacks(task)

  /** Drops the connection and stops all work. The client cannot be used afterwards. */
  fun close() {
    handler.post {
      runCatching { context.unregisterReceiver(adapterReceiver) }
      scanner?.stop(ScanStopReason.USER)
      connection.shutdown()
      handler.removeCallbacksAndMessages(null)
      thread.quitSafely()
    }
  }

  private fun requireUsable() {
    val adapter =
        adapter
            ?: throw BleException(
                BleErrorCode.UNSUPPORTED,
                "This phone does not support Bluetooth Low Energy",
            )
    if (!BlePermissions.granted(context)) {
      throw BleException(BleErrorCode.PERMISSION_MISSING, "Bluetooth permission is not granted")
    }
    if (!adapter.isEnabled) {
      throw BleException(BleErrorCode.BLUETOOTH_OFF, "Bluetooth is turned off")
    }
  }

  private fun requireLocation() {
    if (locationServicesBlocking()) {
      throw BleException(
          BleErrorCode.LOCATION_OFF,
          "This Android version finds Bluetooth devices only while location is turned on",
      )
    }
  }

  private fun locationServicesBlocking(): Boolean {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return false
    val manager = context.getSystemService(LocationManager::class.java) ?: return false
    return !LocationManagerCompat.isLocationEnabled(manager)
  }

  /** Runs [block] on the BLE thread and reports its value. */
  private fun <T> run(done: (Result<T>) -> Unit, block: () -> T) {
    val posted = handler.post { done(runCatching(block)) }
    if (!posted) done(Result.failure(closed()))
  }

  /** Runs [block], which reports through [done] itself unless it fails to start. */
  private fun <T> start(done: (Result<T>) -> Unit, block: () -> Unit) {
    val posted = handler.post { runCatching(block).onFailure { done(Result.failure(it)) } }
    if (!posted) done(Result.failure(closed()))
  }

  private fun closed() = BleException(BleErrorCode.NOT_CONNECTED, "Bluetooth was shut down")
}
