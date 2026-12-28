package com.lunarcompanion.bridge

import android.content.ClipData
import android.content.Intent
import androidx.core.content.FileProvider
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap
import com.lunarcompanion.protocol.Observation
import com.lunarcompanion.protocol.ObservationRecorder
import com.lunarcompanion.protocol.toHex
import java.io.File

/** Gives JavaScript access to the recorded observations. */
class LunarObservationsModule(
    context: ReactApplicationContext,
    private val recorder: ObservationRecorder,
) : NativeLunarObservationsSpec(context) {
  override fun getStatus(promise: Promise) =
      recorder.status(
          promise.settle {
            Arguments.createMap().apply {
              putBoolean("recording", it.recording)
              putDouble("count", it.count.toDouble())
            }
          }
      )

  override fun setRecording(enabled: Boolean, promise: Promise) =
      recorder.setRecording(enabled, promise.unit())

  override fun addNote(text: String, promise: Promise) = recorder.addNote(text, promise.unit())

  override fun getLatest(limit: Double, promise: Promise) =
      recorder.latest(limit.toInt(), promise.settle { found -> found.toArray { it.toMap() } })

  override fun clear(promise: Promise) = recorder.clear(promise.unit())

  override fun share(promise: Promise) = recorder.export { result ->
    promise.unit()(result.mapCatching(::openShareSheet))
  }

  private fun openShareSheet(file: File) {
    val context = reactApplicationContext
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.files", file)
    val send =
        Intent(Intent.ACTION_SEND)
            .setType("text/plain")
            .putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    send.clipData = ClipData.newRawUri(null, uri)
    context.startActivity(
        Intent.createChooser(send, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    )
  }

  companion object {
    const val NAME = NativeLunarObservationsSpec.NAME
  }
}

private fun Observation.toMap(): WritableMap =
    Arguments.createMap().also {
      it.putDouble("id", id.toDouble())
      it.putDouble("atMs", atMs.toDouble())
      it.putString("kind", kind.name)
      it.putString("device", device)
      it.putString("characteristicId", characteristicId)
      it.putString("hex", value?.toHex())
      it.putString("text", text)
    }
