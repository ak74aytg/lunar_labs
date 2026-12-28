package com.lunarcompanion.ble

import java.util.UUID

/**
 * Merges advertisements per device. A device often spreads its name and services over an
 * advertisement and a scan response, so earlier information is kept when a later one omits it.
 */
internal class ScanAggregator {
  private val devices = HashMap<String, DiscoveredDevice>()
  private val changed = LinkedHashSet<String>()

  fun add(
      address: String,
      name: String?,
      rssi: Int,
      serviceUuids: List<UUID>,
      connectable: Boolean,
      nowMs: Long,
  ) {
    val previous = devices[address]
    devices[address] =
        DiscoveredDevice(
            address = address,
            // Some devices, the Lunar Discovery among them, end their name with a zero byte.
            name =
                name?.substringBefore('\u0000')?.takeIf { it.isNotBlank() } ?: previous?.name,
            rssi = rssi,
            serviceUuids = (previous?.serviceUuids.orEmpty() + serviceUuids).distinct(),
            connectable = connectable,
            lastSeenMs = nowMs,
        )
    changed += address
  }

  fun get(address: String): DiscoveredDevice? = devices[address]

  /** Devices changed since the last drain. */
  fun drain(): List<DiscoveredDevice> =
      changed.mapNotNull(devices::get).also { changed.clear() }

  fun clear() {
    devices.clear()
    changed.clear()
  }
}

/**
 * Android silently returns no results to an app that starts more than five scans in 30 seconds.
 * Refusing up front gives the user an explanation instead of an empty list.
 */
internal class ScanStartLimiter(
    private val maxStarts: Int = 5,
    private val windowMs: Long = 30_000,
) {
  private val starts = ArrayDeque<Long>()

  /** Records a start and returns 0, or returns how long to wait. */
  fun tryStart(nowMs: Long): Long {
    while (starts.isNotEmpty() && nowMs - starts.first() >= windowMs) starts.removeFirst()
    if (starts.size >= maxStarts) return windowMs - (nowMs - starts.first())
    starts.addLast(nowMs)
    return 0
  }
}
