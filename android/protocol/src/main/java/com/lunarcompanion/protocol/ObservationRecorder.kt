package com.lunarcompanion.protocol

import android.content.Context
import java.io.File
import java.util.concurrent.Executor
import java.util.concurrent.Executors

/**
 * Stores what the app sees while the user has recording switched on. Safe to call from any thread;
 * storage work and callbacks run on [executor].
 */
class ObservationRecorder
internal constructor(
    private val store: ObservationStore,
    private val exportDirectory: File,
    private val executor: Executor,
    private val now: () -> Long,
) {
  constructor(
      context: Context
  ) : this(
      ObservationStore(context.applicationContext),
      File(context.cacheDir, "observations"),
      Executors.newSingleThreadExecutor(),
      System::currentTimeMillis,
  )

  private var recording = false
  private var device: String? = null
  private var services: String? = null

  data class Status(val recording: Boolean, val count: Long)

  fun status(done: (Result<Status>) -> Unit) = run(done) { Status(recording, store.count()) }

  fun setRecording(enabled: Boolean, done: (Result<Unit>) -> Unit) {
    val at = now()
    run(done) {
      if (enabled && !recording) {
        // Lets a recording that starts during a connection stand on its own.
        device?.let { store.add(at, ObservationKind.CONNECTED, it) }
        services?.let { store.add(at, ObservationKind.SERVICES, device, text = it) }
      }
      recording = enabled
    }
  }

  fun onConnected(name: String) = execute { at ->
    device = name
    if (recording) store.add(at, ObservationKind.CONNECTED, name)
  }

  fun onDisconnected(reason: String?) = execute { at ->
    if (device == null) return@execute
    if (recording) store.add(at, ObservationKind.DISCONNECTED, device, text = reason)
    device = null
    services = null
  }

  fun onServices(description: String) = execute { at ->
    if (services == description) return@execute
    services = description
    if (recording) store.add(at, ObservationKind.SERVICES, device, text = description)
  }

  fun onRead(characteristicId: String, value: ByteArray) =
      record(ObservationKind.READ, characteristicId, value)

  fun onNotification(characteristicId: String, value: ByteArray) =
      record(ObservationKind.NOTIFICATION, characteristicId, value)

  fun onWrite(characteristicId: String, value: ByteArray) =
      record(ObservationKind.WRITE, characteristicId, value)

  fun onSubscriptionChange(characteristicId: String, subscribed: Boolean) =
      record(
          if (subscribed) ObservationKind.SUBSCRIBED else ObservationKind.UNSUBSCRIBED,
          characteristicId,
      )

  /** Notes are always kept: the user typed them on purpose. */
  fun addNote(text: String, done: (Result<Unit>) -> Unit) {
    val at = now()
    run(done) { store.add(at, ObservationKind.NOTE, device, text = text) }
  }

  fun latest(limit: Int, done: (Result<List<Observation>>) -> Unit) =
      run(done) { store.latest(limit) }

  fun clear(done: (Result<Unit>) -> Unit) =
      run(done) {
        store.clear()
        exportDirectory.deleteRecursively()
        Unit
      }

  fun export(done: (Result<File>) -> Unit) =
      run(done) {
        exportDirectory.mkdirs()
        File(exportDirectory, "lunar-observations.jsonl").also(store::exportTo)
      }

  private fun record(kind: ObservationKind, characteristicId: String, value: ByteArray? = null) =
      execute { at ->
        if (recording) store.add(at, kind, device, characteristicId, value)
      }

  /** Takes the time before queueing, so that slow storage does not distort it. */
  private fun execute(block: (atMs: Long) -> Unit) {
    val at = now()
    executor.execute { block(at) }
  }

  private fun <T> run(done: (Result<T>) -> Unit, block: () -> T) =
      executor.execute { done(runCatching(block)) }
}
