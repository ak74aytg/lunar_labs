package com.lunarcompanion.bridge

import android.content.Context
import com.lunarcompanion.ble.AdapterStatus
import com.lunarcompanion.ble.BleEventListener
import com.lunarcompanion.ble.ConnectionPhase
import com.lunarcompanion.ble.ConnectionState
import com.lunarcompanion.ble.DiscoveredDevice
import com.lunarcompanion.ble.KnownDevice
import com.lunarcompanion.ble.LunarBleClient
import com.lunarcompanion.ble.ScanState
import com.lunarcompanion.ble.SubscriptionChange
import com.lunarcompanion.protocol.ObservationRecorder
import com.lunarcompanion.protocol.watch.ConnectedDevice
import com.lunarcompanion.protocol.watch.DaySummary
import com.lunarcompanion.protocol.watch.DayTimeline
import com.lunarcompanion.protocol.watch.WatchDatabase
import com.lunarcompanion.protocol.watch.WatchErrorCode
import com.lunarcompanion.protocol.watch.WatchException
import com.lunarcompanion.protocol.watch.WatchLink
import com.lunarcompanion.protocol.watch.WatchPhase
import com.lunarcompanion.protocol.watch.WatchSession
import com.lunarcompanion.protocol.watch.WatchState
import java.time.LocalDate

/**
 * Joins Bluetooth, the conversation with the watch and storage. The modules of one React context
 * share it, and only translate to and from JavaScript.
 */
class LunarCore
internal constructor(
    context: Context,
    recorder: ObservationRecorder,
    private val database: WatchDatabase,
) {
  /** Receives Bluetooth events on the BLE thread. */
  @Volatile internal var bleEvents: BleEventListener? = null

  /** Called on the BLE thread with the state of the watch, and whether this phone is ringing. */
  @Volatile internal var onWatchState: ((state: WatchState, ringing: Boolean) -> Unit)? = null

  private val keepAlive = KeepAlive(context)
  /** The current connection is in the list of earlier ones. Reconnections do not count again. */
  private var counted = false

  private val ringer = Ringer(context)
  private var ringing = false
  private val stopRinging = Runnable { ring(false) }

  private val session: WatchSession =
      WatchSession(
          object : WatchLink {
            override fun open(done: (Result<Unit>) -> Unit) = client.openChannel(done)

            override fun send(message: ByteArray, done: (Result<Unit>) -> Unit) =
                client.send(message, done)

            override fun schedule(delayMs: Long, task: Runnable) {
              client.schedule(task, delayMs)
            }

            override fun cancel(task: Runnable) = client.cancel(task)
          },
          database,
          object : WatchSession.Listener {
            override fun onState(state: WatchState) {
              if (state.phase == WatchPhase.OFFLINE) ring(false)
              onWatchState?.invoke(state, ringing)
            }

            override fun onFindPhone(searching: Boolean) = ring(searching)
          },
      )

  internal val client: LunarBleClient =
      LunarBleClient(context, RecordingListener(Events(), recorder))

  /** Runs [block] on the BLE thread, where the session lives. If it throws, [done] is told. */
  internal fun <T> watch(done: (Result<T>) -> Unit, block: WatchSession.() -> Unit) {
    val posted =
        client.schedule({
          runCatching { session.block() }.onFailure { done(Result.failure(it)) }
        })
    if (!posted) {
      val error = WatchException(WatchErrorCode.DISCONNECTED, "Bluetooth was shut down")
      done(Result.failure(error))
    }
  }

  /** Connects to a device found by the latest scan, or used before. */
  internal fun connect(address: String, done: (Result<Unit>) -> Unit) =
      watch(done) {
        val known = database.connectedDevice(address)?.let { KnownDevice(it.address, it.name) }
        client.connect(address, known, done)
      }

  internal fun connectedDevices(done: (Result<List<ConnectedDevice>>) -> Unit) =
      watch(done) { done(Result.success(database.connectedDevices())) }

  internal fun forgetConnections(address: String, done: (Result<Unit>) -> Unit) =
      watch(done) {
        database.forgetConnections(address)
        done(Result.success(Unit))
      }

  internal fun watchState(done: (Result<Pair<WatchState, Boolean>>) -> Unit) =
      watch(done) { done(Result.success(state to ringing)) }

  /** Without a connected watch, this is about the one that was used last. */
  internal fun day(day: LocalDate, done: (Result<DaySummary>) -> Unit) =
      watch(done) {
        val address = address ?: database.latestAddress()
        val summary =
            if (address == null) DaySummary.of(day, emptyList()) else database.day(address, day)
        done(Result.success(summary))
      }

  /** About the same watch as [day]. */
  internal fun timeline(day: LocalDate, done: (Result<DayTimeline>) -> Unit) =
      watch(done) {
        val address = address ?: database.latestAddress()
        val timeline =
            if (address == null) DayTimeline.of(day, emptyList())
            else database.timeline(address, day)
        done(Result.success(timeline))
      }

  internal fun stopRinging(done: (Result<Unit>) -> Unit) =
      watch(done) {
        ring(false)
        done(Result.success(Unit))
      }

  internal fun close() {
    client.schedule(stopRinging)
    client.schedule({ keepAlive.stop() })
    client.close()
  }

  private fun ring(on: Boolean) {
    if (on == ringing) return
    client.cancel(stopRinging)
    if (on) {
      ringing = ringer.start()
      client.schedule(stopRinging, MAX_RINGING_MS)
    } else {
      ringing = false
      ringer.stop()
    }
    onWatchState?.invoke(session.state, ringing)
  }

  private inner class Events : BleEventListener {
    override fun onAdapterStatus(status: AdapterStatus) {
      bleEvents?.onAdapterStatus(status)
    }

    override fun onDevices(devices: List<DiscoveredDevice>) {
      bleEvents?.onDevices(devices)
    }

    override fun onScanState(state: ScanState) {
      bleEvents?.onScanState(state)
    }

    override fun onConnectionState(state: ConnectionState) {
      keepAlive.onConnectionState(state)
      countConnection(state)
      // JavaScript shows the watch screen as long as the session knows a watch. This order keeps
      // it from showing another screen in between.
      if (state.hasWatchChannel) session.onConnected(state.address!!)
      bleEvents?.onConnectionState(state)
      if (!state.hasWatchChannel) {
        val over =
            state.phase == ConnectionPhase.DISCONNECTED || state.phase == ConnectionPhase.READY
        session.onDisconnected(reconnecting = !over)
      }
    }

    private fun countConnection(state: ConnectionState) {
      when (state.phase) {
        ConnectionPhase.READY -> {
          if (counted) return
          counted = true
          database.countConnection(state.address!!, state.name, System.currentTimeMillis())
        }
        ConnectionPhase.DISCONNECTED -> counted = false
        else -> Unit
      }
    }

    override fun onSubscriptionChange(change: SubscriptionChange) {
      bleEvents?.onSubscriptionChange(change)
    }

    override fun onNotification(characteristicId: String, value: ByteArray, receivedAtMs: Long) {
      bleEvents?.onNotification(characteristicId, value, receivedAtMs)
    }

    override fun onWatchData(packet: ByteArray) = session.onData(packet)

    override fun onWatchChannelClosed() = session.onChannelClosed()
  }

  private companion object {
    /** In case the watch never says stop. */
    const val MAX_RINGING_MS = 60_000L
  }
}
