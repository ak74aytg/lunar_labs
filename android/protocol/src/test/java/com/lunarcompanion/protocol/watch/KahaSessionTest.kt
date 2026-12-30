package com.lunarcompanion.protocol.watch

import com.lunarcompanion.protocol.toHex
import java.time.ZonedDateTime
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** A watch like the Wave Sigma 3, played after what boAt Crest expects. No real one was seen yet. */
class KahaSessionTest {
  private val events = mutableListOf<String>()
  private val store = FakeStore(events)
  private val rings = mutableListOf<Boolean>()
  private val tasks = mutableListOf<Pair<Long, Runnable>>()
  private var time = 0L
  private var face = 3

  /** Answers by group and command. A missing one stands for no answer. */
  private val answers =
      mutableMapOf<String, () -> String>(
          "00 06" to { "80 06 0b 00 14 1a 0c 1e 14 05 09" },
          "00 87" to { "80 87 05 00 01" },
          "00 86" to { "80 86 05 00 01" },
          "00 91" to { "80 91 05 00 01" },
          "00 08" to { "80 08 05 00 57" },
          "00 02" to { "80 02 09 00 31 2e 30 2e 34" },
          "02 a5" to { "82 a5 05 00 01" },
          "02 0d" to { "82 0d 0b 00 03 01 00 03 00 2c 01" },
          "02 0f" to { "82 0f 06 00 %02x %02x".format(face and 0xff, face shr 8) },
          "02 8f" to { "82 8f 05 00 01" },
      )

  private val link =
      object : WatchLink {
        override fun open(done: (Result<Unit>) -> Unit) = done(Result.success(Unit))

        override fun send(message: ByteArray, done: (Result<Unit>) -> Unit) {
          val text = message.toHex()
          events += text
          done(Result.success(Unit))
          if (text.startsWith("02 8f")) face = message.littleEndian(4)
          answers[text.take(5)]?.let { session.onData(hex(it())) }
        }

        override fun schedule(delayMs: Long, task: Runnable) {
          tasks += time + delayMs to task
        }

        override fun cancel(task: Runnable) {
          tasks.removeAll { it.second === task }
        }
      }

  private val session: WatchSession =
      WatchSession(
          link,
          store,
          object : WatchSession.Listener {
            override fun onState(state: WatchState) = Unit

            override fun onFindPhone(searching: Boolean) {
              rings += searching
            }
          },
          now = { ZonedDateTime.parse("2026-12-30T20:05:09+05:30") },
      )

  private var result: Result<Any>? = null
  private val done: (Result<Any>) -> Unit = { result = it }
  private val error
    get() = (result!!.exceptionOrNull() as WatchException).code

  private fun advance(ms: Long) {
    val end = time + ms
    while (true) {
      val next = tasks.filter { it.first <= end }.minByOrNull { it.first } ?: break
      tasks.remove(next)
      time = next.first
      next.second.run()
    }
    time = end
  }

  private fun becomeReady() {
    store.pairings["AA"] = WatchSession.KAHA_PAIRING
    session.onConnected("AA")
    assertEquals(WatchPhase.READY, session.state.phase)
    events.clear()
  }

  @Test
  fun `recognizes the watch when pairing, and never speaks the other protocol`() {
    session.onConnected("AA")
    assertEquals(emptyList<String>(), events)
    session.pair(done)

    assertTrue(result!!.isSuccess)
    assertEquals(WatchPhase.READY, session.state.phase)
    assertEquals(WatchProtocol.KAHA, session.state.protocol)
    assertTrue(session.state.canBeFound)
    assertFalse(session.state.hasRecordsAndSettings)
    assertEquals(87, session.state.battery)
    assertEquals("1.0.4", session.state.firmware)
    assertArrayEquals(WatchSession.KAHA_PAIRING, store.pairings["AA"])
    assertEquals(
        listOf(
            "00 06 04 00",
            "00 06 04 00",
            "00 87 0e 00 14 1a 0c 1e 14 05 09 2b 05 1e",
            "00 86 05 00 00",
            "00 91 14 00 01" + " 00".repeat(15),
            "00 08 04 00",
            "00 02 04 00",
        ),
        events,
    )
  }

  @Test
  fun `connects again without pairing`() {
    becomeReady()
    session.onDisconnected(reconnecting = true)
    session.onConnected("AA")
    assertEquals(WatchPhase.READY, session.state.phase)
    assertEquals("00 06 04 00", events.first())
    assertFalse(events.any { it.startsWith("00 91") || it.startsWith("ab") })
  }

  @Test
  fun `says when a paired watch does not answer`() {
    answers -= "00 06"
    store.pairings["AA"] = WatchSession.KAHA_PAIRING
    session.onConnected("AA")
    advance(WatchSession.TRIES * WatchSession.ANSWER_TIMEOUT_MS)
    assertEquals(WatchPhase.IDLE, session.state.phase)
    assertTrue(session.state.paired)
    assertEquals("The watch did not answer", session.state.error)
  }

  @Test
  fun `pairing that is cut short leaves nothing behind`() {
    answers -= "00 06"
    session.onConnected("AA")
    session.pair(done)
    session.onChannelClosed()
    assertEquals(WatchErrorCode.DISCONNECTED, error)
    events.clear()

    session.logIn(done)
    assertEquals(WatchErrorCode.NOT_READY, error)
    assertEquals(emptyList<String>(), events)
    assertTrue(store.pairings.isEmpty())
  }

  @Test
  fun `a watch that knows only the basics still becomes ready`() {
    answers.keys.retainAll(setOf("00 06"))
    session.onConnected("AA")
    session.pair(done)
    advance(60_000)
    assertEquals(WatchPhase.READY, session.state.phase)
    assertNull(session.state.battery)
    assertNull(session.state.firmware)
  }

  @Test
  fun `lists the clock faces and changes to another one`() {
    becomeReady()
    session.faces(done)
    assertEquals(WatchFaces(3, listOf(1, 3, 300)), result!!.getOrThrow())

    session.setFace(300, done)
    assertEquals(WatchFaces(300, listOf(1, 3, 300)), result!!.getOrThrow())
    assertEquals("02 8f 06 00 2c 01", events[2])
  }

  @Test
  fun `a long answer can take several packets`() {
    becomeReady()
    answers -= "02 0d"
    session.faces(done)
    session.onData(hex("82 0d 09 00 02 01"))
    assertEquals(1, events.size)
    session.onData(hex("00 03 00"))
    assertEquals(WatchFaces(3, listOf(1, 3)), result!!.getOrThrow())
  }

  @Test
  fun `reports what the watch does not accept or tell`() {
    becomeReady()
    answers["02 8f"] = { "82 8f 05 00 00" }
    session.setFace(7, done)
    assertEquals(WatchErrorCode.REFUSED, error)

    // Says three, but has room for one.
    answers["02 0d"] = { "82 0d 07 00 03 01 00" }
    session.faces(done)
    assertEquals(WatchErrorCode.NOT_REPORTED, error)
  }

  @Test
  fun `refuses functions of the other protocol without sending anything`() {
    becomeReady()
    val functions =
        listOf<WatchSession.() -> Unit>(
            { sync(delete = true) {} },
            { alarms {} },
            { deleteAlarm(1) {} },
            { saveAlarm(Alarm(null, true, 7, 0, 0, "")) {} },
            { stepGoal {} },
            { setStepGoal(8000) {} },
            { schedule(ScheduleSetting.HEART_RATE) {} },
            { profile {} },
        )
    functions.forEach { assertThrows(WatchException::class.java) { session.it() } }
    assertEquals(emptyList<String>(), events)
  }

  @Test
  fun `finds the watch, and rings when the watch looks for the phone`() {
    becomeReady()
    session.findWatch(done)
    assertTrue(result!!.isSuccess)
    session.onData(hex("01 05 06 00 01 01"))
    session.onData(hex("01 05 06 00 01 00"))
    assertEquals(listOf(true, false), rings)
    assertEquals(
        listOf("02 a5 06 00 01 03", "81 05 05 00 01", "81 05 05 00 01"),
        events,
    )
  }

  @Test
  fun `forgets the watch, and can pair again`() {
    becomeReady()
    session.forget()
    assertNull(session.state.protocol)
    assertTrue(store.pairings.isEmpty())
    session.pair(done)
    assertEquals(WatchPhase.READY, session.state.phase)
  }

  @Test
  fun `a time west of Greenwich has a minus sign`() {
    val time = ZonedDateTime.parse("2027-01-02T03:04:05-03:30")
    assertEquals(
        "00 87 0e 00 14 1b 01 02 03 04 05 2d 03 1e",
        KahaCommand.setTime(time).encode().toHex(),
    )
  }
}
