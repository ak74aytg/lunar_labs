package com.lunarcompanion.bridge

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.lunarcompanion.ble.AdapterStatus
import com.lunarcompanion.ble.BleException
import com.lunarcompanion.ble.CharacteristicInfo
import com.lunarcompanion.ble.ConnectionState
import com.lunarcompanion.ble.DiscoveredDevice
import com.lunarcompanion.ble.ScanState
import com.lunarcompanion.ble.ServiceInfo
import com.lunarcompanion.ble.SubscriptionChange
import com.lunarcompanion.protocol.watch.ConnectedDevice

// Field names must match src/ble/NativeLunarBle.ts.

internal fun AdapterStatus.toMap(): WritableMap = map {
  putBoolean("supported", supported)
  putBoolean("enabled", enabled)
  putBoolean("permissionsGranted", permissionsGranted)
  putBoolean("locationServicesBlocking", locationServicesBlocking)
}

internal fun DiscoveredDevice.toMap(): WritableMap = map {
  putString("address", address)
  putString("name", name)
  putInt("rssi", rssi)
  putArray("serviceUuids", serviceUuids.toStrings())
  putBoolean("connectable", connectable)
  putDouble("lastSeenMs", lastSeenMs.toDouble())
}

internal fun ConnectedDevice.toMap(): WritableMap = map {
  putString("address", address)
  putString("name", name)
  putInt("connections", connections)
  lastConnectedMs?.let { putDouble("lastConnectedMs", it.toDouble()) }
      ?: putNull("lastConnectedMs")
}

internal fun ScanState.toMap(): WritableMap = map {
  putBoolean("scanning", scanning)
  putString("stopReason", stopReason?.name)
  putMap("error", error?.toMap())
}

internal fun ConnectionState.toMap(): WritableMap = map {
  putString("phase", phase.name)
  putString("address", address)
  putString("name", name)
  putInt("attempt", attempt)
  retryInMs?.let { putDouble("retryInMs", it.toDouble()) } ?: putNull("retryInMs")
  putMap("error", error?.toMap())
}

internal fun SubscriptionChange.toMap(): WritableMap = map {
  putString("characteristicId", characteristicId)
  putBoolean("subscribed", subscribed)
  putMap("error", error?.toMap())
}

internal fun ServiceInfo.toMap(): WritableMap = map {
  putString("id", id)
  putString("uuid", uuid.toString())
  putBoolean("primary", primary)
  putArray(
      "characteristics",
      Arguments.createArray().also { array ->
        characteristics.forEach { array.pushMap(it.toMap()) }
      },
  )
}

private fun CharacteristicInfo.toMap(): WritableMap = map {
  putString("id", id)
  putString("uuid", uuid.toString())
  putArray("properties", properties.toStrings())
  putBoolean("readable", readable)
  putBoolean("subscribable", subscribable)
  putBoolean("subscribed", subscribed)
  putArray("descriptorUuids", descriptorUuids.toStrings())
}

private fun BleException.toMap(): WritableMap = map {
  putString("code", code.name)
  putString("message", message)
}

internal fun List<Any>.toStrings(): WritableArray =
    Arguments.createArray().also { array -> forEach { array.pushString(it.toString()) } }

internal inline fun map(fill: WritableMap.() -> Unit): WritableMap =
    Arguments.createMap().apply(fill)
