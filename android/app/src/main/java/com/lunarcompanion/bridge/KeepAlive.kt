package com.lunarcompanion.bridge

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import com.lunarcompanion.MainActivity
import com.lunarcompanion.R
import com.lunarcompanion.ble.ConnectionPhase
import com.lunarcompanion.ble.ConnectionState

private const val TAG = "LunarKeepAlive"
private const val CHANNEL_ID = "connection"
private const val NOTIFICATION_ID = 1

/** What the notification says, or null if the service is not needed. Written on the BLE thread. */
@Volatile private var text: String? = null

/**
 * Keeps this app running for as long as the user wants a device to be connected. Without it,
 * Android freezes the app minutes after it leaves the screen, and the connection ends.
 *
 * Confined to the BLE thread.
 */
internal class KeepAlive(private val context: Context) {
  private val notifications = context.getSystemService(NotificationManager::class.java)
  private val wakeLock =
      context
          .getSystemService(PowerManager::class.java)
          .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "lunar:connection")
          .apply { setReferenceCounted(false) }

  fun onConnectionState(state: ConnectionState) {
    if (state.phase == ConnectionPhase.DISCONNECTED) {
      stop()
      return
    }
    // Timers stop while the phone sleeps. This lets a retry and the login that follows finish.
    wakeLock.acquire(AWAKE_MS)
    val next = describe(state)
    if (next == text) return
    val running = text != null
    text = next
    if (running) notifications.notify(NOTIFICATION_ID, notification(context, next)) else start()
  }

  fun stop() {
    if (wakeLock.isHeld) wakeLock.release()
    if (text == null) return
    text = null
    context.stopService(Intent(context, ConnectionService::class.java))
    // An update may have been shown before the service took over the notification.
    notifications.cancel(NOTIFICATION_ID)
  }

  private fun start() {
    notifications.createNotificationChannel(
        NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.connection_channel),
            NotificationManager.IMPORTANCE_LOW,
        )
    )
    try {
      // The user has just tapped Connect, so the app is on the screen and may do this. Unlike
      // startForegroundService, it does not crash if the connection ends before the service runs.
      context.startService(Intent(context, ConnectionService::class.java))
    } catch (e: IllegalStateException) {
      Log.w(TAG, "The connection will not outlast the app being on the screen", e)
    }
  }

  private fun describe(state: ConnectionState): String {
    val name = state.name ?: context.getString(R.string.connection_unnamed)
    val message =
        when (state.phase) {
          ConnectionPhase.READY,
          ConnectionPhase.DISCOVERING_SERVICES -> R.string.connection_ready
          ConnectionPhase.RECONNECTING -> R.string.connection_reconnecting
          ConnectionPhase.WAITING_FOR_BLUETOOTH -> R.string.connection_bluetooth_off
          else -> R.string.connection_connecting
        }
    return context.getString(message, name)
  }

  private companion object {
    /** Longer than one attempt to connect. */
    const val AWAKE_MS = 40_000L
  }
}

/** Holds no logic: that it runs, with a notification, is what keeps the app alive. */
class ConnectionService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  @SuppressLint("InlinedApi")
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val text = text
    if (text == null) {
      stopSelf()
      return START_NOT_STICKY
    }
    try {
      ServiceCompat.startForeground(
          this,
          NOTIFICATION_ID,
          notification(this, text),
          ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE,
      )
    } catch (e: RuntimeException) {
      // Android can refuse, for example if the user has left the app in the meantime.
      Log.w(TAG, "The connection will not outlast the app being on the screen", e)
      stopSelf()
    }
    // The connection lives in this process, so there is nothing to restart without it.
    return START_NOT_STICKY
  }
}

private fun notification(context: Context, text: String): Notification =
    NotificationCompat.Builder(context, CHANNEL_ID)
        .setSmallIcon(R.drawable.ic_launcher_monochrome)
        .setContentTitle(text)
        .setContentIntent(
            PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE,
            )
        )
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setCategory(NotificationCompat.CATEGORY_SERVICE)
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
        .build()
