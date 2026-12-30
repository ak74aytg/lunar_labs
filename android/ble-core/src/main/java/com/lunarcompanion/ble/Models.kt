package com.lunarcompanion.ble

import java.util.UUID

enum class BleErrorCode {
  UNSUPPORTED,
  PERMISSION_MISSING,
  BLUETOOTH_OFF,
  LOCATION_OFF,
  SCAN_TOO_FREQUENT,
  SCAN_FAILED,
  UNKNOWN_DEVICE,
  ALREADY_CONNECTED,
  NOT_CONNECTED,
  CONNECTION_FAILED,
  CONNECTION_LOST,
  UNKNOWN_CHARACTERISTIC,
  NOT_READABLE,
  NOT_SUBSCRIBABLE,
  TIMEOUT,
  GATT_ERROR,
}

class BleException(val code: BleErrorCode, message: String) : Exception(message)

data class AdapterStatus(
    val supported: Boolean,
    val enabled: Boolean,
    val permissionsGranted: Boolean,
    /** True on Android 11 and older when location services are off, which silences scans. */
    val locationServicesBlocking: Boolean,
)

/** What a device advertised. Nothing here is inferred. */
data class DiscoveredDevice(
    val address: String,
    val name: String?,
    val rssi: Int,
    val serviceUuids: List<UUID>,
    val connectable: Boolean,
    val lastSeenMs: Long,
)

/** A device this app was connected to before. */
data class KnownDevice(val address: String, val name: String?)

enum class ScanStopReason {
  USER,
  TIMEOUT,
  CONNECTING,
  BLUETOOTH_OFF,
  FAILED,
}

data class ScanState(
    val scanning: Boolean,
    val stopReason: ScanStopReason? = null,
    val error: BleException? = null,
)

enum class ConnectionPhase {
  DISCONNECTED,
  CONNECTING,
  DISCOVERING_SERVICES,
  READY,
  RECONNECTING,
  WAITING_FOR_BLUETOOTH,
  DISCONNECTING,
}

data class ConnectionState(
    val phase: ConnectionPhase,
    val address: String? = null,
    val name: String? = null,
    /** 0 for the first try, then the number of the current retry. */
    val attempt: Int = 0,
    /** Set while waiting before the next retry. */
    val retryInMs: Long? = null,
    /** Why the link was last lost, or why connecting was given up. */
    val error: BleException? = null,
    /** The device is ready and has the watch's data channel. */
    val hasWatchChannel: Boolean = false,
)

data class CharacteristicInfo(
    /** Opaque handle. UUIDs alone are not unique within a device. */
    val id: String,
    val uuid: UUID,
    val properties: List<String>,
    val readable: Boolean,
    val subscribable: Boolean,
    val subscribed: Boolean,
    val descriptorUuids: List<UUID>,
)

data class ServiceInfo(
    val id: String,
    val uuid: UUID,
    val primary: Boolean,
    val characteristics: List<CharacteristicInfo>,
)

data class SubscriptionChange(
    val characteristicId: String,
    val subscribed: Boolean,
    val error: BleException? = null,
)

/** Called on the BLE thread. */
interface BleEventListener {
  fun onAdapterStatus(status: AdapterStatus)

  /** Only the devices that changed since the previous call. */
  fun onDevices(devices: List<DiscoveredDevice>)

  fun onScanState(state: ScanState)

  fun onConnectionState(state: ConnectionState)

  fun onSubscriptionChange(change: SubscriptionChange)

  fun onNotification(characteristicId: String, value: ByteArray, receivedAtMs: Long)

  /** A packet from the watch's data channel. Also reported as a notification. */
  fun onWatchData(packet: ByteArray) = Unit

  /** Notifications of the watch's data channel were stopped, so nothing more arrives on it. */
  fun onWatchChannelClosed() = Unit

  /** A packet this app is sending on the watch's data channel. */
  fun onWrite(characteristicId: String, value: ByteArray) = Unit
}
