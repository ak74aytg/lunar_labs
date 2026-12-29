package com.lunarcompanion.protocol

enum class ObservationKind {
  CONNECTED,
  DISCONNECTED,
  /** The services and characteristics the device declared. */
  SERVICES,
  READ,
  NOTIFICATION,
  /** A packet this app sent. */
  WRITE,
  SUBSCRIBED,
  UNSUBSCRIBED,
  /** Written by the user, to tie traffic to something they did. */
  NOTE,
}

/** Something that was seen, exactly as it was seen. Interpretations belong in docs/protocol.md. */
class Observation(
    val id: Long,
    val atMs: Long,
    val kind: ObservationKind,
    val device: String?,
    val characteristicId: String? = null,
    val value: ByteArray? = null,
    val text: String? = null,
)

fun ByteArray.toHex(): String = joinToString(" ") { "%02x".format(it) }
