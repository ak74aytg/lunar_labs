package com.lunarcompanion.ble

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.os.Handler
import android.os.SystemClock

/** Runs BLE scans. Confined to the BLE thread. The caller checks permissions first. */
@SuppressLint("MissingPermission")
internal class BleScanner(
    private val adapter: BluetoothAdapter,
    private val handler: Handler,
    private val listener: BleEventListener,
) {
  private val aggregator = ScanAggregator()
  private val limiter = ScanStartLimiter()
  private val platformDevices = HashMap<String, BluetoothDevice>()
  private var activeScanner: BluetoothLeScanner? = null
  private var activeCallback: ScanCallback? = null

  private val flush =
      object : Runnable {
        override fun run() {
          emitChanged()
          handler.postDelayed(this, FLUSH_INTERVAL_MS)
        }
      }
  private val timeout = Runnable { stop(ScanStopReason.TIMEOUT) }

  fun start() {
    if (activeCallback != null) return
    val scanner =
        adapter.bluetoothLeScanner
            ?: throw BleException(BleErrorCode.BLUETOOTH_OFF, "Bluetooth is turned off")
    val waitMs = limiter.tryStart(SystemClock.elapsedRealtime())
    if (waitMs > 0) {
      throw BleException(
          BleErrorCode.SCAN_TOO_FREQUENT,
          "Android limits how often an app may scan. Try again in ${waitMs / 1000 + 1} s",
      )
    }

    forgetDevices()
    // One callback per scan, so late results of a stopped scan can be told apart.
    val callback = Callback()
    val settings =
        ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
    scanner.startScan(null, settings, callback)
    activeScanner = scanner
    activeCallback = callback
    handler.postDelayed(flush, FLUSH_INTERVAL_MS)
    handler.postDelayed(timeout, SCAN_DURATION_MS)
    listener.onScanState(ScanState(scanning = true))
  }

  fun stop(reason: ScanStopReason, error: BleException? = null) {
    val callback = activeCallback ?: return
    activeCallback = null
    handler.removeCallbacks(flush)
    handler.removeCallbacks(timeout)
    // With Bluetooth off the scan is already gone and stopScan throws.
    if (adapter.isEnabled) runCatching { activeScanner?.stopScan(callback) }
    activeScanner = null
    emitChanged()
    listener.onScanState(ScanState(scanning = false, stopReason = reason, error = error))
  }

  /** Discards found devices, whose address types Android forgets when Bluetooth restarts. */
  fun forgetDevices() {
    aggregator.clear()
    platformDevices.clear()
  }

  /** The device as seen by the latest scan, or null. */
  fun find(address: String): Pair<BluetoothDevice, DiscoveredDevice>? {
    val platform = platformDevices[address] ?: return null
    val info = aggregator.get(address) ?: return null
    return platform to info
  }

  private fun emitChanged() {
    val devices = aggregator.drain()
    if (devices.isNotEmpty()) listener.onDevices(devices)
  }

  private inner class Callback : ScanCallback() {
    override fun onScanResult(callbackType: Int, result: ScanResult) {
      handler.post { if (activeCallback === this) add(result) }
    }

    override fun onScanFailed(errorCode: Int) {
      handler.post {
        if (activeCallback === this) {
          stop(
              ScanStopReason.FAILED,
              BleException(BleErrorCode.SCAN_FAILED, "Android could not scan (code $errorCode)"),
          )
        }
      }
    }
  }

  private fun add(result: ScanResult) {
    val address = result.device.address
    platformDevices[address] = result.device
    aggregator.add(
        address = address,
        name = result.scanRecord?.deviceName ?: result.device.name,
        rssi = result.rssi,
        serviceUuids = result.scanRecord?.serviceUuids.orEmpty().map { it.uuid },
        connectable = result.isConnectable,
        nowMs = System.currentTimeMillis(),
    )
  }

  private companion object {
    const val FLUSH_INTERVAL_MS = 500L
    const val SCAN_DURATION_MS = 30_000L
  }
}
