package com.lunarcompanion.protocol.watch

internal const val WATCH_ID = 0x12345678

/** What a watch says about itself. [features] and [moreFeatures] hold the positions that are on. */
internal fun deviceInfo(
    types: List<HealthType> = HealthType.entries,
    features: Set<Int> = emptySet(),
    moreFeatures: Set<Int> = emptySet(),
): ByteArray =
    WATCH_ID.toBytes(4) +
        types.map { it.key.toBytes(2) }.fold(hex("05 ff"), ByteArray::plus) +
        text("") + // ends the list of keys
        text("LDISCOVERY") +
        text("AA:BB:CC:DD:EE:FF") +
        text("JL") +
        text("LD26") +
        text("flag") +
        hex("01 02 00 03") +
        text("AA:BB:CC:DD:EE:00") +
        ByteArray(40) { if (it in features) 1 else 0 } +
        text("") +
        ByteArray(91) { if (it in moreFeatures) 1 else 0 }

internal fun text(value: String) = value.toByteArray() + 0

internal fun heartRate(seconds: Int, bpm: Int) = seconds.toBytes(4) + bytesOf(bpm, 0)
