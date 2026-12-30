package com.lunarcompanion.ble

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothProfile
import android.bluetooth.BluetoothStatusCodes
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.Build
import android.os.Handler

/**
 * The GATT operations this app is able to perform.
 *
 * Two kinds of values can be written to a device: the standard Client Characteristic Configuration
 * descriptor, which turns notifications on and off, and messages on the [WatchChannel]. There is
 * deliberately no way to name another characteristic to write to.
 */
internal interface GattLink {
  /** Android itself waits for the device, for as long as it takes. */
  val waitsForDevice: Boolean
    get() = false

  val services: List<BluetoothGattService>

  fun discoverServices(): Boolean

  fun read(characteristic: BluetoothGattCharacteristic): Boolean

  /** Routes incoming notifications to this app. Sends nothing to the device. */
  fun setLocalNotification(
      characteristic: BluetoothGattCharacteristic,
      enabled: Boolean,
  ): Boolean

  fun writeNotificationConfig(cccd: BluetoothGattDescriptor, mode: NotificationMode): Boolean

  fun requestMtu(mtu: Int): Boolean

  /** Writes one packet to [WatchChannel.command]. */
  fun writeCommand(packet: ByteArray): Boolean

  fun disconnect()

  fun close()
}

internal enum class NotificationMode {
  OFF,
  NOTIFY,
  INDICATE,
}

/** Called on the BLE thread. */
internal interface GattLinkListener {
  fun onLinkState(status: Int, connected: Boolean)

  fun onServicesDiscovered(status: Int)

  fun onServicesChanged()

  fun onRead(characteristic: BluetoothGattCharacteristic, value: ByteArray, status: Int)

  fun onNotification(characteristic: BluetoothGattCharacteristic, value: ByteArray)

  fun onNotificationConfigWritten(cccd: BluetoothGattDescriptor, status: Int)

  fun onMtuChanged(mtu: Int, status: Int)

  fun onCommandWritten(status: Int)
}

internal fun interface GattConnector {
  /**
   * Opens a link, or returns null when Android refuses to try. With [patient], Android may wait
   * until the device is near, which also works while the phone sleeps and timers do not run.
   */
  fun open(listener: GattLinkListener, patient: Boolean): GattLink?
}

@SuppressLint("MissingPermission")
internal class AndroidGattConnector(
    private val context: Context,
    private val adapter: BluetoothAdapter,
    private var device: BluetoothDevice,
    private val handler: Handler,
    /**
     * Set when Bluetooth restarts. Android then forgets whether the address is public or random and
     * assumes public, so connecting to a random address would never succeed. Seeing the device in a
     * scan again teaches Android the right type. The same goes for a device that was not seen since
     * the app started.
     */
    var mustRediscover: Boolean,
) : GattConnector {
  override fun open(listener: GattLinkListener, patient: Boolean): GattLink? {
    if (!mustRediscover) return connect(listener, patient)
    val scanner = adapter.bluetoothLeScanner ?: return null
    return RediscoveringLink(scanner, listener).also { it.start() }
  }

  private fun connect(listener: GattLinkListener, patient: Boolean): GattLink? =
      device
          .connectGatt(
              context,
              /* autoConnect= */ patient,
              CallbackAdapter(listener),
              BluetoothDevice.TRANSPORT_LE,
              BluetoothDevice.PHY_LE_1M_MASK,
              handler,
          )
          ?.let { AndroidGattLink(it, waitsForDevice = patient) }

  /** Scans for the device, then connects. The caller's connection timeout covers both steps. */
  private inner class RediscoveringLink(
      private val scanner: BluetoothLeScanner,
      private val listener: GattLinkListener,
  ) : GattLink {
    private var link: GattLink? = null
    private var scanning = false

    // No address filter: Android would apply it with the same wrong address type.
    private val callback =
        object : ScanCallback() {
          override fun onScanResult(callbackType: Int, result: ScanResult) {
            if (result.device.address == device.address) handler.post { onFound(result.device) }
          }

          override fun onScanFailed(errorCode: Int) {
            handler.post { if (scanning) fail() }
          }
        }

    fun start() {
      val settings =
          ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
      scanner.startScan(null, settings, callback)
      scanning = true
    }

    private fun onFound(found: BluetoothDevice) {
      if (!scanning) return
      stopScan()
      device = found
      mustRediscover = false
      link = connect(listener, patient = false)
      if (link == null) fail()
    }

    private fun fail() {
      stopScan()
      listener.onLinkState(BluetoothGatt.GATT_FAILURE, false)
    }

    private fun stopScan() {
      if (!scanning) return
      scanning = false
      // With Bluetooth off the scan is already gone and stopScan throws.
      if (adapter.isEnabled) runCatching { scanner.stopScan(callback) }
    }

    override val services
      get() = link?.services.orEmpty()

    override fun discoverServices() = link?.discoverServices() ?: false

    override fun read(characteristic: BluetoothGattCharacteristic) =
        link?.read(characteristic) ?: false

    override fun setLocalNotification(
        characteristic: BluetoothGattCharacteristic,
        enabled: Boolean,
    ) = link?.setLocalNotification(characteristic, enabled) ?: false

    override fun writeNotificationConfig(cccd: BluetoothGattDescriptor, mode: NotificationMode) =
        link?.writeNotificationConfig(cccd, mode) ?: false

    override fun requestMtu(mtu: Int) = link?.requestMtu(mtu) ?: false

    override fun writeCommand(packet: ByteArray) = link?.writeCommand(packet) ?: false

    override fun disconnect() {
      link?.disconnect()
    }

    override fun close() {
      stopScan()
      link?.close()
    }
  }
}

@SuppressLint("MissingPermission")
private class AndroidGattLink(
    private val gatt: BluetoothGatt,
    override val waitsForDevice: Boolean,
) : GattLink {
  override val services: List<BluetoothGattService>
    get() = gatt.services

  override fun discoverServices() = gatt.discoverServices()

  override fun read(characteristic: BluetoothGattCharacteristic) =
      gatt.readCharacteristic(characteristic)

  override fun setLocalNotification(
      characteristic: BluetoothGattCharacteristic,
      enabled: Boolean,
  ) = gatt.setCharacteristicNotification(characteristic, enabled)

  override fun writeNotificationConfig(
      cccd: BluetoothGattDescriptor,
      mode: NotificationMode,
  ): Boolean {
    require(cccd.uuid == CCCD_UUID) { "Only the notification descriptor may be written" }
    val value =
        when (mode) {
          NotificationMode.OFF -> BluetoothGattDescriptor.DISABLE_NOTIFICATION_VALUE
          NotificationMode.NOTIFY -> BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
          NotificationMode.INDICATE -> BluetoothGattDescriptor.ENABLE_INDICATION_VALUE
        }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      return gatt.writeDescriptor(cccd, value) == BluetoothStatusCodes.SUCCESS
    }
    @Suppress("DEPRECATION")
    return cccd.setValue(value) && gatt.writeDescriptor(cccd)
  }

  override fun requestMtu(mtu: Int) = gatt.requestMtu(mtu)

  override fun writeCommand(packet: ByteArray): Boolean {
    val command = WatchChannel.find(gatt.services)?.command ?: return false
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      return gatt.writeCharacteristic(command, packet, command.writeType) ==
          BluetoothStatusCodes.SUCCESS
    }
    @Suppress("DEPRECATION")
    return command.setValue(packet) && gatt.writeCharacteristic(command)
  }

  override fun disconnect() = gatt.disconnect()

  override fun close() = gatt.close()
}

private class CallbackAdapter(private val listener: GattLinkListener) : BluetoothGattCallback() {
  override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) =
      listener.onLinkState(status, newState == BluetoothProfile.STATE_CONNECTED)

  override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) =
      listener.onServicesDiscovered(status)

  override fun onServiceChanged(gatt: BluetoothGatt) = listener.onServicesChanged()

  override fun onCharacteristicRead(
      gatt: BluetoothGatt,
      characteristic: BluetoothGattCharacteristic,
      value: ByteArray,
      status: Int,
  ) = listener.onRead(characteristic, value, status)

  // Android 12 and older only call this variant.
  @Deprecated("Deprecated in Android 13")
  @Suppress("DEPRECATION")
  override fun onCharacteristicRead(
      gatt: BluetoothGatt,
      characteristic: BluetoothGattCharacteristic,
      status: Int,
  ) = listener.onRead(characteristic, characteristic.value?.copyOf() ?: ByteArray(0), status)

  override fun onCharacteristicChanged(
      gatt: BluetoothGatt,
      characteristic: BluetoothGattCharacteristic,
      value: ByteArray,
  ) = listener.onNotification(characteristic, value)

  @Deprecated("Deprecated in Android 13")
  @Suppress("DEPRECATION")
  override fun onCharacteristicChanged(
      gatt: BluetoothGatt,
      characteristic: BluetoothGattCharacteristic,
  ) = listener.onNotification(characteristic, characteristic.value?.copyOf() ?: ByteArray(0))

  override fun onDescriptorWrite(
      gatt: BluetoothGatt,
      descriptor: BluetoothGattDescriptor,
      status: Int,
  ) = listener.onNotificationConfigWritten(descriptor, status)

  override fun onMtuChanged(gatt: BluetoothGatt, mtu: Int, status: Int) =
      listener.onMtuChanged(mtu, status)

  override fun onCharacteristicWrite(
      gatt: BluetoothGatt,
      characteristic: BluetoothGattCharacteristic,
      status: Int,
  ) = listener.onCommandWritten(status)
}
