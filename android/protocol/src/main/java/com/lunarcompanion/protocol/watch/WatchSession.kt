package com.lunarcompanion.protocol.watch

import java.time.ZonedDateTime
import kotlin.random.Random

/** Carries bytes between a [WatchSession] and a connected watch. Everything runs on one thread. */
interface WatchLink {
  /** Starts listening to the watch and agrees on a packet size. */
  fun open(done: (Result<Unit>) -> Unit)

  /** Sends one message, in several packets if needed. */
  fun send(message: ByteArray, done: (Result<Unit>) -> Unit)

  fun schedule(delayMs: Long, task: Runnable)

  fun cancel(task: Runnable)
}

/** Keeps pairings and measurements on this phone. */
interface WatchStore {
  /** What the watch said about itself when it was paired, or null if it is not paired. */
  fun pairing(address: String): ByteArray?

  fun savePairing(address: String, info: ByteArray)

  fun forgetPairing(address: String)

  /** Returns the number of new records, once all of them are safely stored. */
  fun save(address: String, records: List<HealthRecord>): Int
}

enum class WatchErrorCode {
  NOT_READY,
  DISCONNECTED,
  NO_ANSWER,
  REFUSED,
  NOT_REPORTED,
  UNKNOWN_FORMAT,
  NOT_DELETED,
}

class WatchException(val code: WatchErrorCode, message: String) : Exception(message)

enum class WatchPhase {
  /** No watch is connected. */
  OFFLINE,
  /** Connected, but nothing is sent until the user asks for it. */
  IDLE,
  /** The watch may be waiting for a confirmation on its screen. */
  PAIRING,
  LOGGING_IN,
  READY,
}

/** The two languages that watches speak on the same data channel. docs/protocol.md has both. */
enum class WatchProtocol {
  /** boAt Lunar Discovery. */
  SMA,
  /** boAt Wave Sigma 3. This app knows only the basics of it. */
  KAHA,
}

data class WatchState(
    /** The device has the watch's data channel. Stays true while reconnecting. */
    val supported: Boolean = false,
    val phase: WatchPhase = WatchPhase.OFFLINE,
    /** This app has paired with the watch before. */
    val paired: Boolean = false,
    val battery: Int? = null,
    val firmware: String? = null,
    /** Known once the watch is paired. */
    val protocol: WatchProtocol? = null,
    /** Only watches that speak [WatchProtocol.SMA] describe themselves. */
    val info: DeviceInfo? = null,
    /** The kind of measurement being copied right now. */
    val syncing: HealthType? = null,
    val error: String? = null,
) {
  val canBeFound
    get() = protocol == WatchProtocol.KAHA || info?.canBeFound == true

  /** This app can copy measurements, and change alarms and settings. */
  val hasRecordsAndSettings
    get() = protocol == WatchProtocol.SMA
}

data class SyncResult(val received: Int, val added: Int)

/**
 * The conversation with one watch. Until the user pairs the watch, it sends nothing.
 *
 * Not thread-safe: call it from the thread that [WatchLink] uses.
 */
class WatchSession(
    private val link: WatchLink,
    private val store: WatchStore,
    private val listener: Listener,
    private val now: () -> ZonedDateTime = ZonedDateTime::now,
    private val newId: () -> Int = { Random.nextInt(1, Int.MAX_VALUE) },
) {
  interface Listener {
    fun onState(state: WatchState)

    /** The watch asks this phone to ring, or to stop ringing. */
    fun onFindPhone(searching: Boolean)
  }

  private class Request(
      val message: Message,
      var tries: Int,
      val timeoutMs: Long,
      val done: (Result<ByteArray>) -> Unit,
  )

  var state = WatchState()
    private set

  /** The connected watch. Kept while reconnecting. */
  var address: String? = null
    private set

  /** Stands for the open channel, or null if the watch is left alone. */
  private var channel: Any? = null
  private val open
    get() = channel != null
  private val isKaha
    get() = protocol == WatchProtocol.KAHA

  private val reader = FrameReader()
  private val kahaReader = KahaReader()
  /** What is spoken now. Differs from the state only while finding out during pairing. */
  private var protocol = WatchProtocol.SMA
  private val queue = ArrayDeque<Request>()
  private var current: Request? = null
  private var pairing: ((Result<Unit>) -> Unit)? = null

  private val answerTimeout = Runnable {
    current?.let { retry(it, failure(WatchErrorCode.NO_ANSWER, "The watch did not answer")) }
  }
  private val pairingTimeout = Runnable {
    endPairing(failure(WatchErrorCode.NO_ANSWER, "The pairing was not confirmed on the watch"))
  }

  /** Call when a device with the watch's data channel is connected. */
  fun onConnected(address: String) {
    if (address != this.address) state = WatchState()
    this.address = address
    val stored = store.pairing(address)
    val kaha = stored != null && stored.contentEquals(KAHA_PAIRING)
    val info = if (kaha) null else stored?.let { DeviceInfo.decode(it) }
    protocol = if (kaha) WatchProtocol.KAHA else WatchProtocol.SMA
    update {
      copy(
          supported = true,
          phase = WatchPhase.IDLE,
          paired = stored != null,
          protocol = if (stored == null) null else this@WatchSession.protocol,
          info = info,
          error = null,
      )
    }
    if (stored != null) logIn {}
  }

  /** Call when the connection is gone. [reconnecting] keeps what is known about the watch. */
  fun onDisconnected(reconnecting: Boolean) {
    if (address == null) return
    endRequests()
    if (reconnecting) {
      update { copy(phase = WatchPhase.OFFLINE, syncing = null) }
    } else {
      address = null
      update { WatchState() }
    }
  }

  /** Call when the watch is still connected, but what it sends no longer arrives. */
  fun onChannelClosed() {
    if (!open) return
    endRequests()
    update {
      copy(
          phase = WatchPhase.IDLE,
          syncing = null,
          error = "The notifications of the watch's data channel were stopped",
      )
    }
  }

  /** Call with every packet that arrives on the watch's data channel. */
  fun onData(packet: ByteArray) {
    // The user can also just listen to the channel. That must not make this app answer.
    if (!open) return
    current?.let {
      // Long answers arrive in many packets.
      link.cancel(answerTimeout)
      link.schedule(it.timeoutMs, answerTimeout)
    }
    when (protocol) {
      WatchProtocol.SMA -> reader.add(packet).forEach(::onFrame)
      WatchProtocol.KAHA -> kahaReader.add(packet)?.let(::onKahaMessage)
    }
  }

  /**
   * Pairs this app with the watch, which may ask for a confirmation, and logs in.
   *
   * Both kinds of watches have the same data channel. So this first asks for the time in the way
   * only one of them understands.
   */
  fun pair(done: (Result<Unit>) -> Unit) =
      begin(WatchPhase.PAIRING, done) { finish ->
        pairing = finish
        protocol = WatchProtocol.KAHA
        request(KahaCommand.readTime(), tries = PROBE_TRIES, timeoutMs = PROBE_TIMEOUT_MS) { answer
          ->
          when {
            answer.isSuccess -> onKahaPaired()
            // The connection may have ended instead.
            open && pairing != null -> pairSma()
          }
        }
      }

  private fun pairSma() {
    protocol = WatchProtocol.SMA
    link.schedule(PAIRING_TIMEOUT_MS, pairingTimeout)
    request(Command.pair(newId())) { answer ->
      answer.fold(
          { if (!accepted(it)) endPairing(refused("The watch refused to pair")) },
          { endPairing(Result.failure(it)) },
      )
    }
  }

  /** These watches have no number to log in with, and do not ask for a confirmation. */
  private fun onKahaPaired() {
    val finish = pairing ?: return
    pairing = null
    store.savePairing(address!!, KAHA_PAIRING)
    update { copy(paired = true, protocol = WatchProtocol.KAHA, info = null) }
    kahaReady(finish) { request(KahaCommand.endPairing(), tries = 1) {} }
  }

  /** Starts a session with a paired watch. Happens by itself after connecting. */
  fun logIn(done: (Result<Unit>) -> Unit) =
      begin(WatchPhase.LOGGING_IN, done) { finish ->
        // Pairing that was cut short leaves the wrong protocol behind.
        protocol = state.protocol ?: WatchProtocol.SMA
        if (isKaha) startKahaSession(finish) else startSession(finish)
      }

  /** Removes the pairing from this phone. Like Crest, this does not tell the watch. */
  fun forget() {
    address?.let(store::forgetPairing)
    endRequests()
    update {
      copy(
          phase = if (phase == WatchPhase.OFFLINE) phase else WatchPhase.IDLE,
          paired = false,
          protocol = null,
          info = null,
          syncing = null,
          error = null,
      )
    }
  }

  /** Reads the battery level and sets the watch's clock to the time of this phone. */
  fun refresh(done: (Result<Unit>) -> Unit) {
    requireReady()
    setClock { clock ->
      readBattery { battery -> done(clock.mapCatching { battery.getOrThrow() }) }
    }
  }

  fun findWatch(done: (Result<Unit>) -> Unit) =
      order(if (isKaha) KahaCommand.findWatch() else Command.findWatch(), done)

  /** Reads which clock face the watch shows, and which others it has if it can tell. */
  fun faces(done: (Result<WatchFaces>) -> Unit) {
    if (!isKaha) {
      ask(Command.readFace(), done, WatchFaces::decodeNumber)
      return
    }
    ask(
        KahaCommand.readFaces(),
        { ids: Result<List<Int>> ->
          ids.fold(
              { all ->
                request(KahaCommand.readFace(), tries = 1) { answer ->
                  done(
                      answer.mapCatching {
                        WatchFaces(WatchFaces.decodeId(it) ?: throw notReported(), all)
                      }
                  )
                }
              },
              { done(Result.failure(it)) },
          )
        },
        WatchFaces::decodeIds,
    )
  }

  /** Shows another clock face, and reports the one the watch shows afterwards. */
  fun setFace(id: Int, done: (Result<WatchFaces>) -> Unit) {
    require(id in 0..(if (isKaha) 0xffff else Byte.MAX_VALUE.toInt())) { "No such clock face" }
    val command = if (isKaha) KahaCommand.setFace(id) else Command.setFace(id)
    order(command) { set -> set.fold({ faces(done) }, { done(Result.failure(it)) }) }
  }

  /**
   * Copies measurements from the watch to this phone.
   *
   * The watch hands out a batch of records and repeats it until the batch is deleted. So without
   * [delete] this gets one batch of each kind and leaves the watch as it is. With [delete] it gets
   * everything, and afterwards only this phone has the records.
   */
  fun sync(delete: Boolean, done: (Result<SyncResult>) -> Unit) {
    requireReady()
    if (isKaha) throw unknownFunction()
    if (state.syncing != null) {
      throw WatchException(WatchErrorCode.NOT_READY, "Measurements are already being copied")
    }
    Sync(delete, done).nextType()
  }

  fun stepGoal(done: (Result<Int>) -> Unit) =
      ask(Command.readStepGoal(), done) { if (it.size < 4) null else ByteReader(it).int32() }

  fun setStepGoal(steps: Int, done: (Result<Unit>) -> Unit) {
    require(steps in 1..100_000) { "Invalid step goal" }
    order(Command.setStepGoal(steps), done)
  }

  fun hour12(done: (Result<Boolean>) -> Unit) =
      ask(Command.readHourFormat(), done) { data -> data.firstOrNull()?.let { it == 1.toByte() } }

  fun setHour12(on: Boolean, done: (Result<Unit>) -> Unit) = order(Command.setHourFormat(on), done)

  fun profile(done: (Result<Profile>) -> Unit) =
      ask(Command.readProfile(), done) { Profile.decode(it) }

  fun setProfile(profile: Profile, done: (Result<Unit>) -> Unit) =
      order(Command.setProfile(profile), done)

  fun schedule(setting: ScheduleSetting, done: (Result<Schedule>) -> Unit) {
    val info = requireOffered(setting)
    ask(Command.readSchedule(setting, info), done) { setting.decode(it, info) }
  }

  fun setSchedule(setting: ScheduleSetting, schedule: Schedule, done: (Result<Unit>) -> Unit) {
    val info = requireOffered(setting)
    order(Command.setSchedule(setting, schedule, info), done)
  }

  fun alarms(done: (Result<List<Alarm>>) -> Unit) =
      ask(Command.readAlarms(), done) { Alarm.decodeAll(it) }

  /** Adds an alarm that has no number yet, or changes the one with the same number. */
  fun saveAlarm(alarm: Alarm, done: (Result<Unit>) -> Unit) {
    if (alarm.id != null) {
      order(Command.updateAlarm(alarm, now().toLocalDateTime()), done)
      return
    }
    alarms { found ->
      found.fold(
          { existing ->
            val used = existing.map { it.id }.toSet()
            val free = Alarm.IDS.firstOrNull { it !in used }
            if (free == null) {
              done(refused("The watch has no room for another alarm"))
            } else {
              val added = Command.createAlarm(alarm.copy(id = free), now().toLocalDateTime())
              request(added) { done(it.map {}) }
            }
          },
          { done(Result.failure(it)) },
      )
    }
  }

  fun deleteAlarm(id: Int, done: (Result<Unit>) -> Unit) = order(Command.deleteAlarm(id), done)

  private inner class Sync(
      private val delete: Boolean,
      private val done: (Result<SyncResult>) -> Unit,
  ) {
    private val address = this@WatchSession.address!!
    private val types = ArrayDeque(HealthType.entries.filter { state.info!!.measures(it) })
    private var received = 0
    private var added = 0
    private var problem: Throwable? = null

    fun nextType() {
      val type = types.removeFirstOrNull()
      if (type != null && open) {
        read(type, previous = null)
        return
      }
      update { copy(syncing = null) }
      done(problem?.let { Result.failure(it) } ?: Result.success(SyncResult(received, added)))
    }

    private fun read(type: HealthType, previous: ByteArray?) {
      update { copy(syncing = type) }
      request(Command.readRecords(type)) { answer ->
        answer
            .mapCatching { batch -> batch to save(type, batch, previous) }
            .fold(
                { (batch, count) ->
                  if (delete && count > 0) clear(type, batch, more = count > 1) else nextType()
                },
                ::skip,
            )
      }
    }

    private fun save(type: HealthType, batch: ByteArray, previous: ByteArray?): Int {
      if (batch.size % type.size != 0) {
        throw WatchException(
            WatchErrorCode.UNKNOWN_FORMAT,
            "The watch sent records of an unknown format. They were not deleted.",
        )
      }
      if (previous != null && batch.contentEquals(previous)) {
        throw WatchException(
            WatchErrorCode.NOT_DELETED,
            "The watch kept records it was asked to delete",
        )
      }
      val records = HealthRecord.decodeAll(type, batch)
      // Once the records are deleted from the watch, this is the only copy.
      added += store.save(address, records)
      received += records.size
      return records.size
    }

    /**
     * Sent only once. If just the answer got lost, a second attempt could delete records that
     * nobody has read yet.
     */
    private fun clear(type: HealthType, batch: ByteArray, more: Boolean) =
        request(Command.deleteRecords(type), tries = 1) { answer ->
          answer.fold({ if (more) read(type, previous = batch) else nextType() }, ::skip)
        }

    /** A problem with one kind of measurement does not hold up the others. */
    private fun skip(error: Throwable) {
      problem = problem ?: error
      nextType()
    }
  }

  /** Opens the channel for something the user asked for. A failure leads back to IDLE. */
  private fun begin(
      phase: WatchPhase,
      done: (Result<Unit>) -> Unit,
      work: (finish: (Result<Unit>) -> Unit) -> Unit,
  ) {
    if (state.phase != WatchPhase.IDLE) {
      throw WatchException(WatchErrorCode.NOT_READY, "The watch is busy or not connected")
    }
    update { copy(phase = phase, error = null) }
    val finish = { result: Result<Unit> ->
      val error = result.exceptionOrNull()
      if (error != null && state.phase != WatchPhase.OFFLINE) {
        update { copy(phase = WatchPhase.IDLE, error = error.message) }
      }
      done(result)
    }
    if (open) {
      work(finish)
      return
    }
    // Set before the watch can send anything, so that nothing it sends is missed.
    val opening = Any().also { channel = it }
    link.open { result ->
      when {
        // Closed in the meantime. By now, something else may be going on.
        channel !== opening -> done(Result.failure(disconnected()))
        result.isSuccess -> work(finish)
        else -> {
          channel = null
          finish(result)
        }
      }
    }
  }

  private fun startSession(finish: (Result<Unit>) -> Unit) {
    val info = state.info
    if (info == null) {
      finish(failure(WatchErrorCode.NOT_READY, "This app is not paired with the watch"))
      return
    }
    update { copy(phase = WatchPhase.LOGGING_IN) }
    request(Command.logIn(info.id)) { answer ->
      answer.fold(
          {
            if (accepted(it)) {
              update { copy(phase = WatchPhase.READY) }
              finish(Result.success(Unit))
              setClock {
                readBattery {}
                readFirmware {}
              }
            } else {
              finish(
                  refused(
                      "The watch does not accept this app. It may have been paired with another " +
                          "app since."
                  )
              )
            }
          },
          { finish(Result.failure(it)) },
      )
    }
  }

  /** There is nothing to log in with. An answer shows that the watch listens. */
  private fun startKahaSession(finish: (Result<Unit>) -> Unit) {
    update { copy(phase = WatchPhase.LOGGING_IN) }
    request(KahaCommand.readTime()) { answer ->
      answer.fold({ kahaReady(finish) {} }, { finish(Result.failure(it)) })
    }
  }

  /** Follows the order of Crest. [greet] comes after what the watch needs to know. */
  private fun kahaReady(finish: (Result<Unit>) -> Unit, greet: () -> Unit) {
    update { copy(phase = WatchPhase.READY) }
    finish(Result.success(Unit))
    setClock {
      request(KahaCommand.setPhoneType(), tries = 1) {}
      greet()
      readBattery {}
      readFirmware {}
    }
  }

  private fun onKahaMessage(message: Frame) {
    if (message.reply) {
      val request = current ?: return
      val command = request.message as? KahaCommand ?: return
      if (message.key != command.key) return
      if (command.confirmed && message.data.firstOrNull() != KahaCommand.SUCCESS) {
        finish(request, refused("The watch refused this request"))
      } else {
        finish(request, Result.success(message.data))
      }
      return
    }
    if (message.key == KahaCommand.FIND_PHONE) {
      link.send(KahaCommand.confirmFindPhone()) {}
      listener.onFindPhone(searching = message.data.take(2) == KahaCommand.SEARCHING)
    }
  }

  private fun onFrame(frame: Frame) {
    if (frame.reply) {
      val request = current ?: return
      if (frame.key != request.message.key || frame.flag != request.message.flag) return
      if (frame.refused) retry(request, refused("The watch refused this request"))
      else finish(request, Result.success(frame.data))
      return
    }
    // Crest confirms every message from the watch, whatever it is about.
    link.send(Frame(frame.key, frame.flag, reply = true).encode()) {}
    when (frame.key) {
      Key.IDENTITY ->
          when (frame.flag) {
            Flag.UPDATE -> onPaired(frame.data)
            Flag.DELETE -> {
              forget()
              update { copy(error = "The watch ended the pairing") }
            }
          }
      Key.BATTERY -> onBattery(frame.data)
      Key.FIND_PHONE ->
          if (frame.flag == Flag.UPDATE && frame.data.isNotEmpty()) {
            listener.onFindPhone(searching = frame.data[0] == 0.toByte())
          }
    }
  }

  private fun onPaired(data: ByteArray) {
    val finish = pairing ?: return
    if (!accepted(data)) {
      endPairing(refused("The pairing was declined on the watch"))
      return
    }
    pairing = null
    link.cancel(pairingTimeout)
    val raw = data.copyOfRange(1, data.size)
    store.savePairing(address!!, raw)
    update {
      copy(paired = true, protocol = WatchProtocol.SMA, info = DeviceInfo.decode(raw))
    }
    startSession(finish)
    // This is the outcome of the request, even if its own answer got lost.
    current?.let { if (it.message.key == Key.IDENTITY) finish(it, Result.success(data)) }
  }

  private fun endPairing(result: Result<Unit>) {
    link.cancel(pairingTimeout)
    val finish = pairing ?: return
    pairing = null
    finish(result)
  }

  private fun setClock(done: (Result<Unit>) -> Unit) {
    if (isKaha) {
      // The first request waits for its turn, so that the time is right when it is sent.
      request(KahaCommand.readTime(), tries = 1) {
        request(KahaCommand.setTime(now()), tries = 1, first = true) { time ->
          done(time.map {})
        }
      }
    } else setSmaClock(done)
  }

  private fun setSmaClock(done: (Result<Unit>) -> Unit) =
      request(Command.setTimeZone(now().offset)) { zone ->
        // Sent at once and only once, because any delay would set the watch to a time in the past.
        request(Command.setTime(now().toLocalDateTime()), tries = 1, first = true) { time ->
          done(zone.mapCatching { time.getOrThrow() }.map {})
        }
      }

  private fun readBattery(done: (Result<Unit>) -> Unit) =
      if (isKaha) {
        request(KahaCommand.readBattery(), tries = 1) { done(it.map(::onBattery)) }
      } else {
        request(Command.readBattery()) { done(it.map(::onBattery)) }
      }

  private fun onBattery(data: ByteArray) {
    val percent = data.firstOrNull() ?: return
    update { copy(battery = percent.toInt().coerceIn(0, 100)) }
  }

  private fun readFirmware(done: (Result<Unit>) -> Unit) {
    if (isKaha) {
      request(KahaCommand.readFirmware(), tries = 1) { answer ->
        done(answer.map { data -> update { copy(firmware = KahaCommand.decodeText(data)) } })
      }
      return
    }
    request(Command.readFirmware()) { answer ->
      done(
          answer.map { data ->
            val version = data.joinToString(".") { (it.toInt() and 0xff).toString() }
            update { copy(firmware = version.ifEmpty { null }) }
          }
      )
    }
  }

  /** Sends a command that changes something. */
  private fun order(command: Message, done: (Result<Unit>) -> Unit) {
    requireReady()
    requireSpoken(command)
    request(command) { done(it.map {}) }
  }

  /** Reads something. Once only, as a watch may simply not know what is asked. */
  private fun <T> ask(command: Message, done: (Result<T>) -> Unit, decode: (ByteArray) -> T?) {
    requireReady()
    requireSpoken(command)
    request(command, tries = 1) { answer ->
      done(answer.mapCatching { decode(it) ?: throw notReported() })
    }
  }

  /** With [first], the request does not wait for the ones that are already in the queue. */
  private fun request(
      command: Message,
      tries: Int = TRIES,
      first: Boolean = false,
      timeoutMs: Long = ANSWER_TIMEOUT_MS,
      done: (Result<ByteArray>) -> Unit,
  ) {
    if (!open) {
      done(Result.failure(disconnected()))
      return
    }
    queue.add(if (first) 0 else queue.size, Request(command, tries, timeoutMs, done))
    sendNext()
  }

  /** The watch handles one request at a time. */
  private fun sendNext() {
    if (current != null) return
    val request = queue.removeFirstOrNull() ?: return
    current = request
    transmit(request)
  }

  private fun transmit(request: Request) {
    request.tries--
    link.schedule(request.timeoutMs, answerTimeout)
    link.send(request.message.encode()) { sent ->
      sent.onFailure { finish(request, Result.failure(it)) }
    }
  }

  /** Tries again, or gives up with [result]. */
  private fun retry(request: Request, result: Result<ByteArray>) {
    link.cancel(answerTimeout)
    // Half a message is of no use to the next attempt.
    resetReaders()
    if (request.tries > 0) transmit(request) else finish(request, result)
  }

  private fun finish(request: Request, result: Result<ByteArray>) {
    if (current !== request) return
    link.cancel(answerTimeout)
    current = null
    request.done(result)
    sendNext()
  }

  private fun endRequests() {
    channel = null
    resetReaders()
    link.cancel(answerTimeout)
    val pending = listOfNotNull(current) + queue
    current = null
    queue.clear()
    pending.forEach { it.done(Result.failure(disconnected())) }
    endPairing(Result.failure(disconnected()))
  }

  private fun resetReaders() {
    reader.reset()
    kahaReader.reset()
  }

  private fun requireReady() {
    if (state.phase != WatchPhase.READY) {
      throw WatchException(WatchErrorCode.NOT_READY, "The app is not logged in to the watch")
    }
  }

  /** Keeps messages of one protocol away from watches that speak the other. */
  private fun requireSpoken(command: Message) {
    if ((command is KahaCommand) != isKaha) throw unknownFunction()
  }

  private fun requireOffered(setting: ScheduleSetting): DeviceInfo {
    requireReady()
    val info = state.info ?: throw unknownFunction()
    if (!setting.isOffered(info)) {
      throw WatchException(WatchErrorCode.NOT_REPORTED, "This watch does not have this setting")
    }
    return info
  }

  private fun update(change: WatchState.() -> WatchState) {
    val next = state.change()
    if (next == state) return
    state = next
    listener.onState(next)
  }

  private fun accepted(answer: ByteArray) = answer.firstOrNull() == 0.toByte()

  private fun <T> refused(message: String) = failure<T>(WatchErrorCode.REFUSED, message)

  private fun notReported() =
      WatchException(WatchErrorCode.NOT_REPORTED, "The watch did not report this setting")

  private fun unknownFunction() =
      WatchException(
          WatchErrorCode.NOT_REPORTED,
          "This app does not know this function of the watch yet",
      )

  private fun disconnected() =
      WatchException(WatchErrorCode.DISCONNECTED, "The connection to the watch has ended")

  private fun <T> failure(code: WatchErrorCode, message: String) =
      Result.failure<T>(WatchException(code, message))

  internal companion object {
    // Both numbers are the ones Crest uses.
    const val ANSWER_TIMEOUT_MS = 8_000L
    const val TRIES = 3
    const val PAIRING_TIMEOUT_MS = 60_000L
    // Watches have answered within 1.3 seconds so far.
    const val PROBE_TIMEOUT_MS = 2_500L
    const val PROBE_TRIES = 2
    /** Stored for a watch without a description. A description is always longer. */
    val KAHA_PAIRING = "kaha".toByteArray()
  }
}
