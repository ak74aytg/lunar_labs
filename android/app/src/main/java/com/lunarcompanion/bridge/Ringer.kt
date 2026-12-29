package com.lunarcompanion.bridge

import android.content.Context
import android.media.AudioAttributes
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build

/** Plays the phone's ringtone at alarm volume, which also works while the phone is silenced. */
internal class Ringer(private val context: Context) {
  private var ringtone: Ringtone? = null

  /** Returns false if this phone has no sound to play. */
  fun start(): Boolean {
    stop()
    val found =
        listOf(RingtoneManager.TYPE_RINGTONE, RingtoneManager.TYPE_ALARM).firstNotNullOfOrNull {
          RingtoneManager.getRingtone(context, RingtoneManager.getDefaultUri(it))
        } ?: return false
    found.audioAttributes =
        AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) found.isLooping = true
    found.play()
    ringtone = found
    return true
  }

  fun stop() {
    ringtone?.stop()
    ringtone = null
  }
}
