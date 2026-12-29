package com.lunarcompanion.protocol.watch

/** What the watch says about itself when it is paired. */
class DeviceInfo
private constructor(
    /** The number this app logs in with. */
    val id: Int,
    val name: String,
    val platform: String,
    val prototype: String,
    val firmwareFlag: String,
    /** Address of the watch's second Bluetooth radio, used for calls and music. */
    val classicAddress: String,
    private val dataKeys: Set<Int>,
    private val features: List<ByteArray>,
) {
  /** Functions some watches have, found by their place in the answer. */
  internal enum class Feature(val group: Int, val index: Int) {
    WATER_REMINDER(0, 6),
    FIND_WATCH(0, 17),
    QUIET_HOURS_ALL_DAY(0, 21),
    QUIET_HOURS_EXCLUSIVE(1, 1),
    STRESS_SCHEDULE(1, 13),
    RAISE_TO_WAKE_2(1, 36),
    HRV_SCHEDULE(1, 80),
  }

  internal fun has(feature: Feature) = features[feature.group][feature.index] == 1.toByte()

  fun measures(type: HealthType) = type.key in dataKeys

  /** Watches with this chip can be found although they do not say so. Crest knows that as well. */
  val canBeFound
    get() = platform == "JL707" || has(Feature.FIND_WATCH)

  companion object {
    fun decode(data: ByteArray): DeviceInfo {
      val reader = ByteReader(data)
      val id = reader.int32()
      val keys = reader.untilZero()
      val name = reader.text()
      reader.text() // Bluetooth address, already known
      val platform = reader.text()
      val prototype = reader.text()
      val firmwareFlag = reader.text()
      reader.bytes(4) // GPS type, buffer size and watch face type
      val classicAddress = reader.text()
      val features = reader.bytes(40)
      reader.text() // default name
      val moreFeatures = reader.bytes(91)
      return DeviceInfo(
          id,
          name,
          platform,
          prototype,
          firmwareFlag,
          classicAddress,
          (0 until keys.size / 2)
              .map { ByteReader(keys.copyOfRange(2 * it, 2 * it + 2)).int16() }
              .toSet(),
          listOf(features, moreFeatures),
      )
    }
  }
}
