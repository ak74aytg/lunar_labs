package com.lunarcompanion.ble

import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattService
import java.util.UUID

/** The watch's data channel, described in docs/protocol.md. Nothing else is ever written to. */
internal class WatchChannel
private constructor(
    /** Takes messages from the phone. */
    val command: BluetoothGattCharacteristic,
    /** Carries messages from the watch. */
    val answer: BluetoothGattCharacteristic,
) {
  companion object {
    val SERVICE_UUID: UUID = UUID.fromString("6e400001-b5a3-f393-e0a9-e50e24dcca9e")
    val COMMAND_UUID: UUID = UUID.fromString("6e400002-b5a3-f393-e0a9-e50e24dcca9e")
    val ANSWER_UUID: UUID = UUID.fromString("6e400003-b5a3-f393-e0a9-e50e24dcca9e")

    /** Returns null if the device does not offer the complete channel. */
    fun find(services: List<BluetoothGattService>): WatchChannel? {
      val service = services.firstOrNull { it.uuid == SERVICE_UUID } ?: return null
      return WatchChannel(
          service.getCharacteristic(COMMAND_UUID) ?: return null,
          service.getCharacteristic(ANSWER_UUID) ?: return null,
      )
    }
  }
}
