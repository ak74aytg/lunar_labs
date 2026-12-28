package com.lunarcompanion.bridge

import android.bluetooth.BluetoothAdapter
import android.content.Intent
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.lunarcompanion.ble.AdapterStatus
import com.lunarcompanion.ble.BleErrorCode
import com.lunarcompanion.ble.BleEventListener
import com.lunarcompanion.ble.BleException
import com.lunarcompanion.ble.BlePermissions
import com.lunarcompanion.ble.ConnectionState
import com.lunarcompanion.ble.DiscoveredDevice
import com.lunarcompanion.ble.LunarBleClient
import com.lunarcompanion.ble.ScanState
import com.lunarcompanion.ble.SubscriptionChange

/** Translates between JavaScript and [LunarBleClient]. Holds no Bluetooth logic. */
class LunarBleModule(context: ReactApplicationContext) :
    NativeLunarBleSpec(context), BleEventListener {
  private val client = LunarBleClient(context, this)

  override fun invalidate() {
    client.close()
    super.invalidate()
  }

  override fun getRequiredPermissions(): WritableArray =
      Arguments.fromList(BlePermissions.required())

  override fun getAdapterStatus(promise: Promise) = promise.resolve(client.adapterStatus().toMap())

  override fun requestEnableBluetooth(promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.reject(BleErrorCode.BLUETOOTH_OFF.name, "Open the app to turn on Bluetooth")
      return
    }
    try {
      activity.startActivity(Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE))
      promise.resolve(null)
    } catch (e: RuntimeException) {
      promise.reject(
          BleErrorCode.BLUETOOTH_OFF.name,
          "Turn on Bluetooth in the system settings",
          e,
      )
    }
  }

  override fun startScan(promise: Promise) = client.startScan(promise.unit())

  override fun stopScan(promise: Promise) = client.stopScan(promise.unit())

  override fun connect(address: String, promise: Promise) =
      client.connect(address, promise.unit())

  override fun disconnect(promise: Promise) = client.disconnect(promise.unit())

  override fun getConnectionState(promise: Promise) =
      client.connectionState(promise.settle { it.toMap() })

  override fun getServices(promise: Promise) =
      client.services(promise.settle { services -> services.toArray { it.toMap() } })

  override fun readCharacteristic(characteristicId: String, promise: Promise) =
      client.read(characteristicId, promise.settle { it.toHex() })

  override fun subscribe(characteristicId: String, promise: Promise) =
      client.subscribe(characteristicId, promise.unit())

  override fun unsubscribe(characteristicId: String, promise: Promise) =
      client.unsubscribe(characteristicId, promise.unit())

  override fun onAdapterStatus(status: AdapterStatus) =
      emitOnAdapterStatus(status.toMap())

  override fun onDevices(devices: List<DiscoveredDevice>) =
      emitOnDevices(
          Arguments.createMap().apply { putArray("devices", devices.toArray { it.toMap() }) }
      )

  override fun onScanState(state: ScanState) = emitOnScanState(state.toMap())

  override fun onConnectionState(state: ConnectionState) =
      emitOnConnectionState(state.toMap())

  override fun onSubscriptionChange(change: SubscriptionChange) =
      emitOnSubscriptionChange(change.toMap())

  override fun onNotification(
      characteristicId: String,
      value: ByteArray,
      receivedAtMs: Long,
  ) =
      emitOnNotification(
          Arguments.createMap().apply {
            putString("characteristicId", characteristicId)
            putString("hex", value.toHex())
            putDouble("receivedAtMs", receivedAtMs.toDouble())
          }
      )

  companion object {
    const val NAME = NativeLunarBleSpec.NAME
  }
}

private fun Promise.unit(): (Result<Unit>) -> Unit = settle { null }

private fun <T> Promise.settle(convert: (T) -> Any?): (Result<T>) -> Unit = { result ->
  result.fold(
      { resolve(convert(it)) },
      { error ->
        val code = (error as? BleException)?.code ?: BleErrorCode.GATT_ERROR
        reject(code.name, error.message ?: error.toString(), error)
      },
  )
}

private fun <T> List<T>.toArray(convert: (T) -> WritableMap): WritableArray =
    Arguments.createArray().also { array -> forEach { array.pushMap(convert(it)) } }
