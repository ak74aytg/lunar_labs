package com.lunarcompanion.ble

import android.bluetooth.BluetoothGattCharacteristic as Characteristic

/** Decodes the property bit field defined by the Bluetooth Core Specification. */
internal fun describeProperties(bits: Int): List<String> =
    listOf(
            Characteristic.PROPERTY_BROADCAST to "broadcast",
            Characteristic.PROPERTY_READ to "read",
            Characteristic.PROPERTY_WRITE_NO_RESPONSE to "writeWithoutResponse",
            Characteristic.PROPERTY_WRITE to "write",
            Characteristic.PROPERTY_NOTIFY to "notify",
            Characteristic.PROPERTY_INDICATE to "indicate",
            Characteristic.PROPERTY_SIGNED_WRITE to "signedWrite",
            Characteristic.PROPERTY_EXTENDED_PROPS to "extendedProperties",
        )
        .filter { (mask, _) -> bits and mask != 0 }
        .map { it.second }

internal fun describeGattStatus(status: Int): String {
  val meaning =
      when (status) {
        0x02 -> "read not permitted"
        0x03 -> "write not permitted"
        0x05 -> "the device requires pairing"
        0x06 -> "request not supported"
        0x08 -> "not authorized, or connection timed out"
        0x0D -> "invalid length"
        0x0F -> "the device requires an encrypted link"
        0x13 -> "closed by the device"
        0x16 -> "closed by this phone"
        0x3E -> "connection could not be established"
        0x85 -> "generic Android GATT error"
        0x89 -> "pairing failed"
        0x93 -> "connection timed out"
        else -> null
      }
  val code = "GATT status $status"
  return if (meaning == null) code else "$meaning ($code)"
}
