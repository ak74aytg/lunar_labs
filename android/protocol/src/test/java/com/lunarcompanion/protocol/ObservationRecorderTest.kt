package com.lunarcompanion.protocol

import com.lunarcompanion.protocol.ObservationKind.CONNECTED
import com.lunarcompanion.protocol.ObservationKind.NOTE
import com.lunarcompanion.protocol.ObservationKind.NOTIFICATION
import com.lunarcompanion.protocol.ObservationKind.READ
import com.lunarcompanion.protocol.ObservationKind.SERVICES
import com.lunarcompanion.protocol.ObservationKind.WRITE
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], manifest = Config.NONE)
class ObservationRecorderTest {
  @get:Rule val folder = TemporaryFolder()
  private var time = 100L
  private val recorder by lazy {
    ObservationRecorder(
        ObservationStore(RuntimeEnvironment.getApplication(), name = null),
        folder.root.resolve("export"),
        { it.run() },
        { time++ },
    )
  }

  private fun all(): List<Observation> {
    var found = emptyList<Observation>()
    recorder.latest(100) { found = it.getOrThrow().reversed() }
    return found
  }

  @Test
  fun `keeps nothing but notes until recording starts`() {
    recorder.onConnected("Watch")
    recorder.onNotification("c", byteArrayOf(1))
    recorder.addNote("hello") {}
    assertEquals(listOf(NOTE), all().map { it.kind })
  }

  @Test
  fun `a recording started while connected includes the device and its services`() {
    recorder.onConnected("Watch")
    recorder.onServices("s1")
    recorder.setRecording(true) {}
    recorder.onWrite("d", byteArrayOf(1))
    recorder.onNotification("c", byteArrayOf(0, -1))

    val found = all()
    assertEquals(listOf(CONNECTED, SERVICES, WRITE, NOTIFICATION), found.map { it.kind })
    assertTrue(found.all { it.device == "Watch" })
    assertArrayEquals(byteArrayOf(0, -1), found.last().value)
  }

  @Test
  fun `stops, and forgets the device after a disconnection`() {
    recorder.setRecording(true) {}
    recorder.onConnected("Watch")
    recorder.onDisconnected(null)
    recorder.setRecording(false) {}
    recorder.onRead("c", byteArrayOf(1))
    recorder.setRecording(true) {}
    assertEquals(2, all().size)
  }

  @Test
  fun `exports raw values in order and clears`() {
    recorder.setRecording(true) {}
    recorder.onConnected("Watch")
    recorder.onRead("c", byteArrayOf(0x0a, -1))
    recorder.onRead("c", ByteArray(0))
    recorder.addNote("said \"hi\"\nagain") {}

    recorder.export { result ->
      val lines = result.getOrThrow().readLines().map(::JSONObject)
      assertEquals(listOf(CONNECTED, READ, READ, NOTE), lines.map { ObservationKind.valueOf(it.getString("kind")) })
      assertEquals("0a ff", lines[1].getString("hex"))
      assertEquals("", lines[2].getString("hex"))
      assertFalse(lines[0].has("hex"))
      assertEquals("said \"hi\"\nagain", lines[3].getString("text"))
    }
    recorder.clear {}
    assertTrue(all().isEmpty())
    assertFalse(folder.root.resolve("export").exists())
  }
}
