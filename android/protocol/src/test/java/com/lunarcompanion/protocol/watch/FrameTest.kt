package com.lunarcompanion.protocol.watch

import com.lunarcompanion.protocol.toHex
import java.time.LocalDateTime
import java.time.ZoneOffset
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The expected bytes were calculated outside this code, with the checksum table of boAt Crest. */
class FrameTest {
  private fun Command.hex() = encode().toHex()

  @Test
  fun `encodes messages like Crest`() {
    assertEquals("ab 01 00 03 fc a0 02 03 10", Command.readBattery().hex())
    assertEquals("ab 01 00 07 22 c8 03 01 20 12 34 56 78", Command.pair(0x12345678).hex())
    assertEquals("ab 01 00 07 11 c8 03 02 20 12 34 56 78", Command.logIn(0x12345678).hex())
    assertEquals("ab 01 00 03 00 b7 02 34 00", Command.findWatch().hex())
    assertEquals(
        "ab 01 00 09 a9 4f 02 01 00 1a 0c 1d 14 05 09",
        Command.setTime(LocalDateTime.of(2026, 12, 29, 20, 5, 9)).hex(),
    )
    assertEquals(
        "ab 01 00 04 b6 21 02 02 00 16",
        Command.setTimeZone(ZoneOffset.ofHoursMinutes(5, 30)).hex(),
    )
    assertEquals(
        "ab 01 00 04 fd 21 02 02 00 f2",
        Command.setTimeZone(ZoneOffset.ofHoursMinutes(-3, -30)).hex(),
    )
  }

  @Test
  fun `decodes an answer`() {
    val frame = Frame.decode(hex("ab 11 00 04 86 bd 02 03 10 57"))!!
    assertEquals(Key.BATTERY, frame.key)
    assertEquals(Flag.READ, frame.flag)
    assertEquals("57", frame.data.toHex())
    assertTrue(frame.reply)
    assertFalse(frame.refused)
    assertTrue(Frame.decode(hex("ab 31 00 03 fc a0 02 03 10"))!!.refused)
  }

  @Test
  fun `rejects damaged messages`() {
    val good = "ab 11 00 04 86 bd 02 03 10 57"
    assertNull("value", Frame.decode(hex(good.dropLast(2) + "58")))
    assertNull("checksum", Frame.decode(hex(good.replace("86", "87"))))
    assertNull("length", Frame.decode(hex(good.replace("00 04", "00 05"))))
    assertNull("start", Frame.decode(hex(good.replace("ab", "aa"))))
    assertNull("too short", Frame.decode(hex("ab 01 00 00 00 00")))
    assertNull("empty", Frame.decode(ByteArray(0)))
  }

  @Test
  fun `joins a message that arrives in pieces`() {
    val message = Frame(0x0503, Flag.READ, ByteArray(600) { it.toByte() }, reply = true).encode()
    val reader = FrameReader()
    val packets = message.toList().chunked(20).map { it.toByteArray() }
    val frames = packets.map(reader::add)

    assertTrue(frames.dropLast(1).all { it.isEmpty() })
    assertEquals(600, frames.last().single().data.size)
  }

  @Test
  fun `splits messages that arrive together`() {
    val frames =
        FrameReader().add(hex("ab 11 00 04 86 bd 02 03 10 57 ab 01 00 04 67 70 02 03 00 2a"))
    assertEquals(listOf("57", "2a"), frames.map { it.data.toHex() })
  }

  @Test
  fun `finds the next message after damage`() {
    val reader = FrameReader()
    assertTrue(reader.add(hex("00 01 02")).isEmpty())
    // One wrong byte in the first message must not swallow the second.
    val frames = reader.add(hex("ab 11 00 04 86 bd 02 03 10 58 ab 01 00 04 67 70 02 03 00 2a"))
    assertEquals(listOf("2a"), frames.map { it.data.toHex() })
  }
}
