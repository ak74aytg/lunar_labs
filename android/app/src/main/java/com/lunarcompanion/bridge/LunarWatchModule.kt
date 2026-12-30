package com.lunarcompanion.bridge

import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.lunarcompanion.protocol.watch.ScheduleSetting
import com.lunarcompanion.protocol.watch.WatchSession
import java.time.LocalDate

/** Translates between JavaScript and [WatchSession]. Knows nothing about messages or Bluetooth. */
class LunarWatchModule(
    context: ReactApplicationContext,
    private val core: LunarCore,
) : NativeLunarWatchSpec(context) {
  init {
    core.onWatchState = { state, ringing -> emitOnState(state.toMap(ringing)) }
  }

  override fun invalidate() {
    core.close()
    super.invalidate()
  }

  override fun getState(promise: Promise) =
      core.watchState(promise.settle { (state, ringing) -> state.toMap(ringing) })

  override fun pair(promise: Promise) = tell(promise) { pair(it) }

  override fun logIn(promise: Promise) = tell(promise) { logIn(it) }

  override fun forget(promise: Promise) =
      tell(promise) {
        forget()
        it(Result.success(Unit))
      }

  override fun refresh(promise: Promise) = tell(promise) { refresh(it) }

  override fun findWatch(promise: Promise) = tell(promise) { findWatch(it) }

  override fun getFaces(promise: Promise) = ask(promise, { it.toMap() }) { faces(it) }

  override fun setFace(id: Double, promise: Promise) =
      ask(promise, { it.toMap() }) { setFace(id.toInt(), it) }

  override fun stopRinging(promise: Promise) = core.stopRinging(promise.unit())

  override fun copyMeasurements(deleteFromWatch: Boolean, promise: Promise) =
      ask(promise, { it.toMap() }) { sync(deleteFromWatch, it) }

  override fun getDay(daysAgo: Double, promise: Promise) {
    val day = LocalDate.now().minusDays(daysAgo.toLong())
    core.day(day, promise.settle { it.toMap(day) })
  }

  override fun getTimeline(daysAgo: Double, promise: Promise) =
      core.timeline(
          LocalDate.now().minusDays(daysAgo.toLong()),
          promise.settle { it.toMap() },
      )

  override fun getStepGoal(promise: Promise) = ask(promise, { it }) { stepGoal(it) }

  override fun setStepGoal(steps: Double, promise: Promise) =
      tell(promise) { setStepGoal(steps.toInt(), it) }

  override fun getHour12(promise: Promise) = ask(promise, { it }) { hour12(it) }

  override fun setHour12(on: Boolean, promise: Promise) = tell(promise) { setHour12(on, it) }

  override fun getProfile(promise: Promise) = ask(promise, { it.toMap() }) { profile(it) }

  override fun setProfile(profile: ReadableMap, promise: Promise) =
      tell(promise) { setProfile(profile.toProfile(), it) }

  override fun getSchedule(setting: String, promise: Promise) =
      ask(promise, { it.toMap() }) { schedule(ScheduleSetting.valueOf(setting), it) }

  override fun setSchedule(setting: String, schedule: ReadableMap, promise: Promise) =
      tell(promise) {
        setSchedule(ScheduleSetting.valueOf(setting), schedule.toSchedule(), it)
      }

  override fun getAlarms(promise: Promise) =
      ask(promise, { alarms -> alarms.toArray { it.toMap() } }) { alarms(it) }

  override fun saveAlarm(alarm: ReadableMap, promise: Promise) =
      tell(promise) { saveAlarm(alarm.toAlarm(), it) }

  override fun deleteAlarm(id: Double, promise: Promise) =
      tell(promise) { deleteAlarm(id.toInt(), it) }

  private fun tell(promise: Promise, action: WatchSession.((Result<Unit>) -> Unit) -> Unit) {
    val done = promise.unit()
    core.watch(done) { action(done) }
  }

  private fun <T> ask(
      promise: Promise,
      convert: (T) -> Any?,
      question: WatchSession.((Result<T>) -> Unit) -> Unit,
  ) {
    val done = promise.settle(convert)
    core.watch(done) { question(done) }
  }

  companion object {
    const val NAME = NativeLunarWatchSpec.NAME
  }
}
