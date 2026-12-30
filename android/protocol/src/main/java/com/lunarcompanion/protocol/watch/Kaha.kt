package com.lunarcompanion.protocol.watch

import java.time.ZonedDateTime
import kotlin.math.abs

/**
 * Puts together the messages of a watch that speaks the KaHa protocol, such as the Wave Sigma 3:
 * ```
 * group | command | length | data
 * 1       1         2        0 or more bytes
 * ```
 * The length is little-endian and counts the whole message. An answer has the highest bit of the
 * group set. There is no checksum and no start byte, so a message always begins with a packet.
 */
internal class KahaReader {
  private var buffer = ByteArray(0)

  fun reset() {
    buffer = ByteArray(0)
  }

  /** Returns the message that [packet] completes, or null. */
  fun add(packet: ByteArray): Frame? {
    buffer += packet
    if (buffer.size < HEADER) return null
    val length = buffer.littleEndian(2)
    if (length > MAX_LENGTH) {
      reset()
      return null
    }
    if (buffer.size < length) return null
    val message = buffer
    reset()
    val group = message[0].toInt() and 0xff
    return Frame(
        key = ((group and GROUP) shl 8) or (message[1].toInt() and 0xff),
        flag = KahaCommand.FLAG,
        data = message.copyOfRange(HEADER, message.size),
        reply = group and ANSWER != 0,
    )
  }

  companion object {
    const val HEADER = 4
    private const val ANSWER = 0x80
    private const val GROUP = 0x7f
    /** More than any answer this app asks for. Something longer is not a message. */
    private const val MAX_LENGTH = 1024
  }
}

/**
 * A message this app can send to a watch that speaks the KaHa protocol. As with [Command], the
 * functions below are the complete list. The protocol also has commands that switch off Bluetooth
 * (`06 80`), reset the watch (`06 81`) or switch it off (`06 82`). They must never be added.
 */
internal class KahaCommand
private constructor(
    override val key: Int,
    private val data: ByteArray = ByteArray(0),
    /** The answer begins with [SUCCESS] if the watch did what it was asked to. */
    val confirmed: Boolean = false,
) : Message {
  override val flag
    get() = FLAG

  override fun encode(): ByteArray {
    val length = KahaReader.HEADER + data.size
    return key.toBytes(2) + bytesOf(length, length shr 8) + data
  }

  companion object {
    /** The protocol has no flags. */
    const val FLAG = 0

    const val SUCCESS: Byte = 1

    /** Sent by the watch. [SEARCHING] starts the search, anything else ends it. */
    const val FIND_PHONE = 0x0105
    val SEARCHING = listOf<Byte>(1, 1)

    private const val CONNECTED = 1
    private const val START = 1
    private const val RINGS = 3

    /** Every watch of this kind knows it, and it changes nothing. So it also tells the kind. */
    fun readTime() = KahaCommand(0x0006)

    fun setTime(time: ZonedDateTime): KahaCommand {
      val offset = time.offset.totalSeconds / 60
      return KahaCommand(
          0x0087,
          with(time) {
            bytesOf(
                year / 100,
                year % 100,
                monthValue,
                dayOfMonth,
                hour,
                minute,
                second,
                (if (offset < 0) '-' else '+').code,
                abs(offset) / 60,
                abs(offset) % 60,
            )
          },
          confirmed = true,
      )
    }

    /** Tells the watch that this phone runs Android. */
    fun setPhoneType() = KahaCommand(0x0086, bytesOf(0))

    /** Tells the watch that pairing is complete. */
    fun endPairing() = KahaCommand(0x0091, bytesOf(CONNECTED).copyOf(16))

    fun readBattery() = KahaCommand(0x0008)

    fun readFirmware() = KahaCommand(0x0002)

    fun findWatch() = KahaCommand(0x02a5, bytesOf(START, RINGS))

    fun readFaces() = KahaCommand(0x020d)

    fun readFace() = KahaCommand(0x020f)

    fun setFace(id: Int) =
        KahaCommand(0x028f, bytesOf(id, id shr 8), confirmed = true)

    /** Text up to the first zero byte, or null if it is not readable. */
    fun decodeText(data: ByteArray): String? =
        ByteReader(data).text().trim().takeIf { text ->
          text.isNotEmpty() && text.all { it in ' '..'~' }
        }

    /** The answer Crest gives when the watch looks for the phone. */
    fun confirmFindPhone(): ByteArray = bytesOf(0x81, 0x05, 0x05, 0x00, 0x01)
  }
}

/** The number in the two bytes at [index], least significant first. */
internal fun ByteArray.littleEndian(index: Int): Int =
    (this[index].toInt() and 0xff) or ((this[index + 1].toInt() and 0xff) shl 8)

/** The clock faces on a watch. */
data class WatchFaces(
    /** The one that is shown now. */
    val current: Int,
    /** All that can be chosen, or null if the watch only tells the current one. */
    val ids: List<Int>?,
) {
  internal companion object {
    /** The answer of a Lunar Discovery: a signed byte. A negative number is not a clock face. */
    fun decodeNumber(data: ByteArray): WatchFaces? =
        data.firstOrNull()?.takeIf { it >= 0 }?.let { WatchFaces(it.toInt(), ids = null) }

    /** A count, and two bytes for each clock face. Null if it does not have this format. */
    fun decodeIds(data: ByteArray): List<Int>? {
      val count = (data.firstOrNull() ?: return null).toInt() and 0xff
      if (count == 0 || data.size < 1 + 2 * count) return null
      return (0 until count).map { data.littleEndian(1 + 2 * it) }.distinct()
    }

    fun decodeId(data: ByteArray): Int? = if (data.size < 2) null else data.littleEndian(0)
  }
}
