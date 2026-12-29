package com.lunarcompanion.protocol.watch

internal fun bytesOf(vararg values: Int) = ByteArray(values.size) { values[it].toByte() }

/** The lowest [count] bytes, most significant first. */
internal fun Int.toBytes(count: Int): ByteArray {
  val value = this
  return ByteArray(count) { (value shr (8 * (count - 1 - it))).toByte() }
}

/** UTF-8 text in a field of exactly [size] bytes. The rest, at least one byte, is zero. */
internal fun String.toField(size: Int): ByteArray {
  var text = this
  // Shortens by whole characters, so that none is cut in half.
  while (text.toByteArray().size >= size) {
    text = text.dropLast(if (text.last().isLowSurrogate()) 2 else 1)
  }
  return text.toByteArray().copyOf(size)
}

/** Reads big-endian values. Missing bytes read as zero, as firmware may leave out later fields. */
internal class ByteReader(private val bytes: ByteArray) {
  private var position = 0

  fun int8(): Int = (bytes.getOrNull(position++)?.toInt() ?: 0) and 0xff

  fun int16(): Int = (int8() shl 8) or int8()

  fun int24(): Int = (int16() shl 8) or int8()

  fun int32(): Int = (int16() shl 16) or int16()

  fun bytes(count: Int) = ByteArray(count) { int8().toByte() }

  /** Everything up to the next zero byte, which is skipped. */
  fun untilZero(): ByteArray {
    val start = position.coerceAtMost(bytes.size)
    var end = start
    while (end < bytes.size && bytes[end] != 0.toByte()) end++
    position = end + 1
    return bytes.copyOfRange(start, end)
  }

  fun text() = untilZero().decodeToString()
}
