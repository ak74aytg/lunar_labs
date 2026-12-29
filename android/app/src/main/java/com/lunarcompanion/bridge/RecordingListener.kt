package com.lunarcompanion.bridge

import com.lunarcompanion.ble.BleEventListener
import com.lunarcompanion.ble.ConnectionPhase
import com.lunarcompanion.ble.ConnectionState
import com.lunarcompanion.ble.ServiceInfo
import com.lunarcompanion.ble.SubscriptionChange
import com.lunarcompanion.protocol.ObservationRecorder

/** Passes BLE events on unchanged and hands a copy to the recorder. */
internal class RecordingListener(
    private val target: BleEventListener,
    private val recorder: ObservationRecorder,
) : BleEventListener by target {
  override fun onConnectionState(state: ConnectionState) {
    when (state.phase) {
      ConnectionPhase.READY -> recorder.onConnected(state.name ?: "Unnamed device")
      ConnectionPhase.DISCONNECTED,
      ConnectionPhase.RECONNECTING,
      ConnectionPhase.WAITING_FOR_BLUETOOTH -> recorder.onDisconnected(state.error?.message)
      else -> Unit
    }
    target.onConnectionState(state)
  }

  override fun onSubscriptionChange(change: SubscriptionChange) {
    recorder.onSubscriptionChange(change.characteristicId, change.subscribed)
    target.onSubscriptionChange(change)
  }

  override fun onNotification(characteristicId: String, value: ByteArray, receivedAtMs: Long) {
    recorder.onNotification(characteristicId, value)
    target.onNotification(characteristicId, value, receivedAtMs)
  }

  override fun onWrite(characteristicId: String, value: ByteArray) {
    recorder.onWrite(characteristicId, value)
    target.onWrite(characteristicId, value)
  }
}

internal fun describe(services: List<ServiceInfo>): String =
    services.joinToString("\n") { service ->
      (listOf("service ${service.id}") +
              service.characteristics.map { c ->
                "  characteristic ${c.id} [${c.properties.joinToString()}]" +
                    c.descriptorUuids.joinToString("") { "\n    descriptor $it" }
              })
          .joinToString("\n")
    }
