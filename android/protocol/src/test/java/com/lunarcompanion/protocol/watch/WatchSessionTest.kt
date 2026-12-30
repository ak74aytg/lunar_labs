package com.lunarcompanion.protocol.watch

import com.lunarcompanion.protocol.toHex
import com.lunarcompanion.protocol.watch.WatchPhase.IDLE
import com.lunarcompanion.protocol.watch.WatchPhase.OFFLINE
import com.lunarcompanion.protocol.watch.WatchPhase.PAIRING
import com.lunarcompanion.protocol.watch.WatchPhase.READY
import java.time.ZonedDateTime
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class WatchSessionTest {
  /** What happened, in order: messages the app sent, and batches it stored. */
  private val events = mutableListOf<String>()
  private val watch = FakeWatch(events)
  private val store = FakeStore(events)
  private val rings = mutableListOf<Boolean>()
  private val session =
      WatchSession(
          watch,
          store,
          object : WatchSession.Listener {
            override fun onState(state: WatchState) = Unit

            override fun onFindPhone(searching: Boolean) {
              rings += searching
            }
          },
          now = { ZonedDateTime.parse("2026-12-29T20:05:09+05:30") },
          newId = { WATCH_ID },
      )

  init {
    watch.session = session
  }

  private var result: Result<Any>? = null
  private val done: (Result<Any>) -> Unit = {
    assertNull("Finished twice", result)
    result = it
  }

  private val error
    get() = (result!!.exceptionOrNull() as WatchException).code

  private fun becomeReady(info: ByteArray = deviceInfo()) {
    store.pairings["AA"] = info
    session.onConnected("AA")
    assertEquals(READY, session.state.phase)
    events.clear()
  }

  /** Pairing first asks in the other protocol, which this watch ignores. */
  private fun startPairing(done: (Result<Unit>) -> Unit) {
    session.pair(done)
    if (watch.opens) skipProbe()
  }

  private fun skipProbe() {
    watch.advance(WatchSession.PROBE_TRIES * WatchSession.PROBE_TIMEOUT_MS)
    assertEquals(List(2) { "other 00 06 04 00" }, events.take(2))
    repeat(2) { events.removeAt(0) }
  }

  @Test
  fun `sends nothing until the user asks`() {
    session.onConnected("AA")
    // The user may listen to the raw channel. Even then the app stays silent.
    session.onData(hex("ab 01 00 04 67 70 02 03 00 2a"))
    watch.advance(600_000)

    assertEquals(emptyList<String>(), events)
    assertEquals(IDLE, session.state.phase)
    assertFalse(session.state.paired)
  }

  @Test
  fun `pairs, remembers the watch and logs in`() {
    session.onConnected("AA")
    startPairing(done)
    assertEquals(PAIRING, session.state.phase)
    assertNull(result)

    watch.push(Key.IDENTITY, Flag.UPDATE, bytesOf(0) + deviceInfo())
    assertTrue(result!!.isSuccess)
    assertEquals(READY, session.state.phase)
    assertEquals("LDISCOVERY", session.state.info?.name)
    assertArrayEquals(deviceInfo(), store.pairings["AA"])
    assertEquals(
        listOf(
            "0301/20 12 34 56 78",
            "confirm 0301/00",
            "0302/20 12 34 56 78",
            "0202/00 16",
            "0201/00 1a 0c 1d 14 05 09",
            "0203/10",
            "0204/10",
        ),
        events,
    )
  }

  @Test
  fun `nothing delays the clock, and an old time is never sent`() {
    store.pairings["AA"] = deviceInfo()
    watch.answers[Key.TIME_ZONE] = { null }
    watch.answers[Key.TIME] = { null }
    session.onConnected("AA")
    watch.advance(4 * WatchSession.ANSWER_TIMEOUT_MS)

    assertEquals(
        listOf(
            "0302/20 12 34 56 78",
            "0202/00 16",
            "0202/00 16",
            "0202/00 16",
            "0201/00 1a 0c 1d 14 05 09",
            "0203/10",
            "0204/10",
        ),
        events,
    )
  }

  @Test
  fun `the clock does not wait for measurements either`() {
    val type = HealthType.HEART_RATE
    becomeReady(deviceInfo(listOf(type)))
    watch.answers[type.key] = { null }
    session.sync(delete = true) {}
    session.refresh(done)
    watch.answers -= type.key
    session.onData(Frame(type.key, Flag.READ, heartRate(100, 60), reply = true).encode())

    val time = "0201/00 1a 0c 1d 14 05 09"
    assertEquals(
        listOf("0503/10", "save 1", "0202/00 16", time, "0503/30", "0203/10"),
        events,
    )
    assertTrue(result!!.isSuccess)
  }

  @Test
  fun `a declined pairing leaves nothing behind`() {
    session.onConnected("AA")
    startPairing(done)
    watch.push(Key.IDENTITY, Flag.UPDATE, bytesOf(1))

    assertEquals(WatchErrorCode.REFUSED, error)
    assertEquals(IDLE, session.state.phase)
    assertTrue(store.pairings.isEmpty())
  }

  @Test
  fun `a watch can refuse to pair at once`() {
    watch.answers[Key.IDENTITY] = { bytesOf(1) }
    session.onConnected("AA")
    startPairing(done)
    assertEquals(WatchErrorCode.REFUSED, error)
  }

  @Test
  fun `pairing waits only so long for a confirmation`() {
    session.onConnected("AA")
    startPairing(done)
    watch.advance(WatchSession.PAIRING_TIMEOUT_MS)
    assertEquals(WatchErrorCode.NO_ANSWER, error)

    // A confirmation that comes too late must not pair.
    watch.push(Key.IDENTITY, Flag.UPDATE, bytesOf(0) + deviceInfo())
    assertTrue(store.pairings.isEmpty())
    assertEquals(IDLE, session.state.phase)
  }

  @Test
  fun `pairs even if the answer to the request got lost`() {
    watch.answers[Key.IDENTITY] = { null }
    session.onConnected("AA")
    startPairing(done)
    watch.push(Key.IDENTITY, Flag.UPDATE, bytesOf(0) + deviceInfo())

    assertEquals(READY, session.state.phase)
    assertEquals(1, events.count { it.startsWith("0301/20") })
  }

  @Test
  fun `logs in again after a reconnection`() {
    becomeReady()
    session.onDisconnected(reconnecting = true)
    assertEquals(OFFLINE, session.state.phase)
    assertTrue(session.state.supported)
    assertEquals(87, session.state.battery)

    session.onConnected("AA")
    assertEquals("0302/20 12 34 56 78", events.first())
    assertEquals(READY, session.state.phase)
  }

  @Test
  fun `a refused login keeps the app out`() {
    watch.answers[Key.SESSION] = { bytesOf(1) }
    store.pairings["AA"] = deviceInfo()
    session.onConnected("AA")

    assertEquals(IDLE, session.state.phase)
    assertTrue(session.state.paired)
    assertTrue(session.state.error!!.contains("does not accept this app"))
    assertThrows(WatchException::class.java) { session.findWatch(done) }
    assertEquals(listOf("0302/20 12 34 56 78"), events)
  }

  @Test
  fun `nothing knows a device that is gone for good`() {
    becomeReady()
    session.onDisconnected(reconnecting = false)
    assertEquals(WatchState(), session.state)
  }

  @Test
  fun `asks three times and then gives up`() {
    becomeReady()
    watch.silent = true
    session.findWatch(done)
    watch.advance(3 * WatchSession.ANSWER_TIMEOUT_MS - 1)
    assertNull(result)
    watch.advance(1)

    assertEquals(WatchErrorCode.NO_ANSWER, error)
    assertEquals(List(3) { "0234/00" }, events)
    // The next request is not affected.
    watch.silent = false
    result = null
    session.findWatch(done)
    assertTrue(result!!.isSuccess)
  }

  @Test
  fun `a long answer has as much time as it needs`() {
    becomeReady()
    watch.silent = true
    session.sync(delete = false, done)
    val answer =
        Frame(Key.HEART_RATE_SCHEDULE, 0, ByteArray(200), reply = true).encode() +
            Frame(HealthType.ACTIVITY.key, Flag.READ, ByteArray(160), reply = true).encode()
    for (packet in answer.toList().chunked(20)) {
      watch.advance(WatchSession.ANSWER_TIMEOUT_MS - 1)
      session.onData(packet.toByteArray())
    }
    assertEquals(HealthType.HEART_RATE, session.state.syncing)
    assertEquals(1, events.count { it == "0502/10" })
  }

  @Test
  fun `sends one request at a time`() {
    becomeReady()
    watch.silent = true
    session.findWatch(done)
    session.setStepGoal(8000) {}
    assertEquals(listOf("0234/00"), events)

    session.onData(Frame(Key.FIND_WATCH, Flag.UPDATE, reply = true).encode())
    assertEquals(listOf("0234/00", "0207/00 00 00 1f 40"), events)
  }

  @Test
  fun `copying without deleting reads each kind once`() {
    becomeReady(deviceInfo(listOf(HealthType.HEART_RATE, HealthType.SLEEP)))
    watch.batch(HealthType.HEART_RATE, heartRate(100, 60) + heartRate(200, 70))
    session.sync(delete = false, done)

    assertEquals(SyncResult(received = 2, added = 2), result!!.getOrThrow())
    assertEquals(listOf("0503/10", "save 2", "0505/10", "save 0"), events)
    assertNull(session.state.syncing)
  }

  @Test
  fun `saves every batch before deleting it`() {
    becomeReady(deviceInfo(listOf(HealthType.HEART_RATE)))
    watch.batch(HealthType.HEART_RATE, heartRate(100, 60) + heartRate(200, 70))
    watch.batch(HealthType.HEART_RATE, heartRate(300, 80) + heartRate(400, 90))
    session.sync(delete = true, done)

    assertEquals(SyncResult(received = 4, added = 4), result!!.getOrThrow())
    assertEquals(
        listOf(
            "0503/10",
            "save 2",
            "0503/30",
            "0503/10",
            "save 2",
            "0503/30",
            "0503/10",
            "save 0",
        ),
        events,
    )
  }

  @Test
  fun `never deletes what it could not save`() {
    becomeReady(deviceInfo(listOf(HealthType.HEART_RATE)))
    watch.batch(HealthType.HEART_RATE, heartRate(100, 60))
    store.full = true
    session.sync(delete = true, done)

    assertTrue(result!!.isFailure)
    assertEquals(listOf("0503/10"), events)
    assertNull(session.state.syncing)
  }

  @Test
  fun `never deletes records of an unknown format`() {
    becomeReady(deviceInfo(listOf(HealthType.HEART_RATE)))
    watch.batch(HealthType.HEART_RATE, heartRate(100, 60) + bytesOf(1))
    session.sync(delete = true, done)

    assertEquals(WatchErrorCode.UNKNOWN_FORMAT, error)
    assertEquals(listOf("0503/10"), events)
  }

  @Test
  fun `stops when the watch does not delete`() {
    becomeReady(deviceInfo(listOf(HealthType.HEART_RATE)))
    watch.batch(HealthType.HEART_RATE, heartRate(100, 60) + heartRate(200, 70))
    watch.keepsRecords = true
    session.sync(delete = true, done)

    assertEquals(WatchErrorCode.NOT_DELETED, error)
    assertEquals(1, events.count { it == "0503/30" })
  }

  @Test
  fun `never repeats a deletion`() {
    becomeReady(deviceInfo(listOf(HealthType.HEART_RATE)))
    watch.batch(HealthType.HEART_RATE, heartRate(100, 60) + heartRate(200, 70))
    watch.answers[HealthType.HEART_RATE.key] = { request ->
      if (request.flag == Flag.READ) heartRate(100, 60) + heartRate(200, 70) else null
    }
    session.sync(delete = true, done)
    watch.advance(600_000)

    // The answer may be all that got lost. Deleting again could hit records nobody has read.
    assertEquals(listOf("0503/10", "save 2", "0503/30"), events)
    assertEquals(WatchErrorCode.NO_ANSWER, error)
  }

  @Test
  fun `a late answer to a read does not confirm a deletion`() {
    becomeReady(deviceInfo(listOf(HealthType.HEART_RATE, HealthType.SLEEP)))
    val batch = heartRate(100, 60)
    watch.answers[HealthType.HEART_RATE.key] = { if (it.flag == Flag.READ) batch else null }
    session.sync(delete = true, done)
    session.onData(Frame(HealthType.HEART_RATE.key, Flag.READ, batch, reply = true).encode())

    assertEquals(HealthType.HEART_RATE, session.state.syncing)
    assertEquals(listOf("0503/10", "save 1", "0503/30"), events)
  }

  @Test
  fun `a problem with one kind does not hold up the others`() {
    becomeReady(deviceInfo(listOf(HealthType.HEART_RATE, HealthType.SLEEP)))
    watch.batch(HealthType.HEART_RATE, bytesOf(1))
    watch.batch(HealthType.SLEEP, ByteArray(7))
    session.sync(delete = false, done)

    assertEquals(listOf("0503/10", "0505/10", "save 1"), events)
    assertEquals(WatchErrorCode.UNKNOWN_FORMAT, error)
    assertNull(session.state.syncing)
  }

  @Test
  fun `tells a refusal from silence`() {
    becomeReady()
    watch.refuses = true
    session.findWatch(done)
    assertEquals(WatchErrorCode.REFUSED, error)
    assertEquals(3, events.size)
  }

  @Test
  fun `a lost connection ends everything that was open`() {
    becomeReady()
    watch.silent = true
    session.sync(delete = true, done)
    var second: Result<Unit>? = null
    session.findWatch { second = it }
    events.clear()
    session.onDisconnected(reconnecting = true)

    assertEquals(emptyList<String>(), events)
    assertEquals(WatchErrorCode.DISCONNECTED, error)
    assertTrue(second!!.isFailure)
    assertNull(session.state.syncing)
    events.clear()
    watch.advance(600_000)
    assertEquals(emptyList<String>(), events)
  }

  @Test
  fun `stopped notifications end the session until the user logs in again`() {
    session.onConnected("AA")
    session.onChannelClosed()
    assertNull("The channel was not in use", session.state.error)

    becomeReady()
    watch.silent = true
    session.findWatch(done)
    session.onChannelClosed()
    assertEquals(WatchErrorCode.DISCONNECTED, error)
    assertEquals(IDLE, session.state.phase)
    assertNotNull(session.state.error)

    watch.silent = false
    result = null
    session.logIn(done)
    assertEquals(READY, session.state.phase)
  }

  @Test
  fun `a channel that opens late does not disturb what follows`() {
    store.pairings["AA"] = deviceInfo()
    watch.opensLate = true
    session.onConnected("AA")
    session.forget()
    session.pair(done)
    watch.openings.removeFirst()(Result.success(Unit))
    assertEquals(PAIRING, session.state.phase)
    assertEquals(emptyList<String>(), events)

    watch.openings.removeFirst()(Result.success(Unit))
    skipProbe()
    assertEquals(listOf("0301/20 12 34 56 78"), events)
    assertNull(result)
  }

  @Test
  fun `a failed channel leads back to where it started`() {
    watch.opens = false
    session.onConnected("AA")
    startPairing(done)
    assertTrue(result!!.isFailure)
    assertEquals(IDLE, session.state.phase)
    assertEquals("no channel", session.state.error)

    watch.opens = true
    startPairing {}
    assertEquals(PAIRING, session.state.phase)
    assertNull(session.state.error)
  }

  @Test
  fun `confirms and handles what the watch sends by itself`() {
    becomeReady()
    watch.push(Key.BATTERY, Flag.UPDATE, bytesOf(42))
    watch.push(Key.FIND_PHONE, Flag.UPDATE, bytesOf(0))
    watch.push(Key.FIND_PHONE, Flag.UPDATE, bytesOf(1))
    watch.push(0x0777, Flag.UPDATE, bytesOf(1))

    assertEquals(42, session.state.battery)
    assertEquals(listOf(true, false), rings)
    assertEquals(
        listOf(
            "confirm 0203/00",
            "confirm 0213/00",
            "confirm 0213/00",
            "confirm 0777/00",
        ),
        events,
    )
  }

  @Test
  fun `forgets the pairing when the watch ends it`() {
    becomeReady()
    watch.push(Key.IDENTITY, Flag.DELETE, bytesOf(0))
    assertTrue(store.pairings.isEmpty())
    assertEquals(IDLE, session.state.phase)
    assertEquals("The watch ended the pairing", session.state.error)
  }

  @Test
  fun `forgetting a watch sends nothing`() {
    becomeReady()
    session.forget()
    watch.advance(600_000)
    assertEquals(emptyList<String>(), events)
    assertTrue(store.pairings.isEmpty())
    assertThrows(WatchException::class.java) { session.sync(delete = true, done) }
  }

  @Test
  fun `a new alarm gets the first free number`() {
    becomeReady()
    val existing = Alarm(0, true, 7, 0, 0, "Work")
    watch.answers[Key.ALARM] = { command ->
      if (command.flag == Flag.READ) existing.encode(ZonedDateTime.now().toLocalDateTime())
      else ByteArray(0)
    }
    session.saveAlarm(Alarm(null, true, 6, 30, 0x1f, "Run"), done)

    assertTrue(result!!.isSuccess)
    assertEquals("0210/10 ff", events[0])
    // Number 1, on from Monday to Friday, next date, 06:30, "Run".
    assertTrue(events[1], events[1].startsWith("0210/20 01 9f 1a 0c 1e 06 1e 52 75 6e 00"))
  }

  @Test
  fun `refuses settings the watch does not have`() {
    becomeReady()
    assertThrows(WatchException::class.java) {
      session.schedule(ScheduleSetting.WATER_REMINDER) {}
    }
    assertEquals(emptyList<String>(), events)
  }

  @Test
  fun `changes the clock face and reports what the watch shows`() {
    becomeReady()
    var face = 2
    watch.answers[Key.WATCH_FACE] = {
      if (it.flag == Flag.UPDATE) face = it.data[0].toInt()
      if (it.flag == Flag.READ) bytesOf(face) else bytesOf(0)
    }
    session.faces(done)
    assertEquals(WatchFaces(2, null), result!!.getOrThrow())

    result = null
    session.setFace(3, done)
    assertEquals(WatchFaces(3, null), result!!.getOrThrow())
    assertEquals(listOf("021f/10", "021f/00 03", "021f/10"), events)
    assertThrows(IllegalArgumentException::class.java) { session.setFace(128) {} }
    assertThrows(IllegalArgumentException::class.java) { session.setFace(-1) {} }
  }

  @Test
  fun `says when the watch does not tell its clock face`() {
    becomeReady()
    session.faces(done)
    assertEquals(WatchErrorCode.NOT_REPORTED, error)
  }

  @Test
  fun `reads and changes settings`() {
    becomeReady()
    watch.answers[Key.STEP_GOAL] = { hex("00 00 27 10") }
    session.stepGoal(done)
    assertEquals(10_000, result!!.getOrThrow())

    result = null
    watch.answers[Key.HOUR_FORMAT] = { bytesOf(1) }
    session.hour12(done)
    assertEquals(true, result!!.getOrThrow())

    result = null
    watch.answers[Key.STEP_GOAL] = { ByteArray(0) }
    session.stepGoal(done)
    assertEquals(WatchErrorCode.NOT_REPORTED, error)
  }
}

/** Plays the watch and the clock. */
private class FakeWatch(private val events: MutableList<String>) : WatchLink {
  lateinit var session: WatchSession
  var silent = false
  var opens = true
  var opensLate = false
  val openings = ArrayDeque<(Result<Unit>) -> Unit>()
  var keepsRecords = false
  var refuses = false
  /** Answers by key. Null stands for no answer. */
  val answers =
      mutableMapOf<Int, (Frame) -> ByteArray?>(
          Key.BATTERY to { bytesOf(87) },
          Key.FIRMWARE to { bytesOf(1, 0, 12) },
          Key.IDENTITY to { bytesOf(0) },
          Key.SESSION to { bytesOf(0) },
      )
  private val batches = mutableMapOf<Int, ArrayDeque<ByteArray>>()
  private val tasks = mutableListOf<Pair<Long, Runnable>>()
  private var time = 0L

  fun batch(type: HealthType, records: ByteArray) {
    batches.getOrPut(type.key, ::ArrayDeque) += records
  }

  fun push(key: Int, flag: Int, data: ByteArray) = session.onData(Frame(key, flag, data).encode())

  fun advance(ms: Long) {
    val end = time + ms
    while (true) {
      val next = tasks.filter { it.first <= end }.minByOrNull { it.first } ?: break
      tasks.remove(next)
      time = next.first
      next.second.run()
    }
    time = end
  }

  override fun open(done: (Result<Unit>) -> Unit) {
    if (opensLate) openings += done
    else done(if (opens) Result.success(Unit) else Result.failure(Exception("no channel")))
  }

  override fun send(message: ByteArray, done: (Result<Unit>) -> Unit) {
    val frame = Frame.decode(message)
    if (frame == null) {
      events += "other ${message.toHex()}"
      done(Result.success(Unit))
      return
    }
    val name = "%04x/%02x".format(frame.key, frame.flag)
    if (frame.reply) {
      assertEquals(0, frame.data.size)
      events += "confirm $name"
      done(Result.success(Unit))
      return
    }
    events += "$name ${frame.data.toHex()}".trim()
    done(Result.success(Unit))
    if (silent) return
    val answer = answers[frame.key]
    val data = if (answer != null) answer(frame) else records(frame)
    if (data == null) return
    session.onData(Frame(frame.key, frame.flag, data, reply = true, refused = refuses).encode())
  }

  private fun records(frame: Frame): ByteArray {
    val waiting = batches[frame.key]
    if (frame.flag == Flag.DELETE && !keepsRecords) waiting?.removeFirst()
    return if (frame.flag == Flag.READ) waiting?.firstOrNull() ?: ByteArray(0) else ByteArray(0)
  }

  override fun schedule(delayMs: Long, task: Runnable) {
    tasks += time + delayMs to task
  }

  override fun cancel(task: Runnable) {
    tasks.removeAll { it.second === task }
  }
}

internal class FakeStore(private val events: MutableList<String>) : WatchStore {
  val pairings = mutableMapOf<String, ByteArray>()
  var full = false

  override fun pairing(address: String) = pairings[address]

  override fun savePairing(address: String, info: ByteArray) {
    pairings[address] = info
  }

  override fun forgetPairing(address: String) {
    pairings -= address
  }

  override fun save(address: String, records: List<HealthRecord>): Int {
    check(!full) { "Disk full" }
    events += "save ${records.size}"
    return records.size
  }
}
