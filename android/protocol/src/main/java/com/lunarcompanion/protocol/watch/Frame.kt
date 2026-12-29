package com.lunarcompanion.protocol.watch

/**
 * One message on the watch's data channel. Numbers are big-endian:
 * ```
 * ab | header | length | crc | command, key, flag | data
 * 1    1        2        2     3                    0 or more bytes
 * ```
 * Length and checksum cover everything that follows the checksum.
 */
internal class Frame(
    /** Command and key in one number: 0x0203 is command 02, key 03. */
    val key: Int,
    val flag: Int,
    val data: ByteArray = ByteArray(0),
    /** Answers a message with the same key and flag. */
    val reply: Boolean = false,
    /** The receiver could not accept the message. */
    val refused: Boolean = false,
) {
  fun encode(): ByteArray {
    val body = key.toBytes(2) + flag.toByte() + data
    require(body.size <= 0xffff) { "Message too long" }
    val header =
        VERSION or (if (reply) HEADER_REPLY else 0) or (if (refused) HEADER_REFUSED else 0)
    return bytesOf(START, header) + body.size.toBytes(2) + crc16(body).toBytes(2) + body
  }

  companion object {
    const val START = 0xab
    /** Bytes before the ones that length and checksum cover. */
    const val PREFIX = 6
    private const val VERSION = 0x01
    private const val HEADER_REPLY = 0x10
    private const val HEADER_REFUSED = 0x20
    private const val MIN_BODY = 3

    /** Returns null unless [bytes] is exactly one undamaged message. */
    fun decode(bytes: ByteArray): Frame? {
      val reader = ByteReader(bytes)
      if (bytes.size < PREFIX + MIN_BODY || reader.int8() != START) return null
      val header = reader.int8()
      val length = reader.int16()
      val crc = reader.int16()
      val body = bytes.copyOfRange(PREFIX, bytes.size)
      if (length != body.size || crc != crc16(body)) return null
      return Frame(
          key = reader.int16(),
          flag = reader.int8(),
          data = body.copyOfRange(MIN_BODY, body.size),
          reply = header and HEADER_REPLY != 0,
          refused = header and HEADER_REFUSED != 0,
      )
    }
  }
}

/** CRC-16/ARC. */
internal fun crc16(bytes: ByteArray): Int {
  var crc = 0
  for (byte in bytes) {
    crc = crc xor (byte.toInt() and 0xff)
    repeat(8) { crc = if (crc and 1 != 0) (crc ushr 1) xor 0xa001 else crc ushr 1 }
  }
  return crc
}

/** Puts messages together again: a long one arrives in several packets. */
internal class FrameReader {
  private var buffer = ByteArray(0)

  fun reset() {
    buffer = ByteArray(0)
  }

  /** Returns the messages that [packet] completes. Damaged ones are dropped. */
  fun add(packet: ByteArray): List<Frame> {
    buffer += packet
    val frames = mutableListOf<Frame>()
    while (true) {
      val start = buffer.indexOf(Frame.START.toByte())
      if (start < 0) {
        reset()
        return frames
      }
      buffer = buffer.copyOfRange(start, buffer.size)
      if (buffer.size < Frame.PREFIX) return frames
      val size = Frame.PREFIX + ByteReader(buffer.copyOfRange(2, 4)).int16()
      if (buffer.size < size) return frames
      val frame = Frame.decode(buffer.copyOf(size))
      // After damage, the next message begins at some later start byte.
      buffer = buffer.copyOfRange(if (frame == null) 1 else size, buffer.size)
      if (frame != null) frames += frame
    }
  }
}
