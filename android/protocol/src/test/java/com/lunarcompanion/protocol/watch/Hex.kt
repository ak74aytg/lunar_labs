package com.lunarcompanion.protocol.watch

/** "ab 01" as bytes. */
internal fun hex(text: String): ByteArray =
    text.filterNot { it.isWhitespace() }.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
