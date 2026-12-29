package com.lunarcompanion.bridge

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.lunarcompanion.protocol.ObservationRecorder
import com.lunarcompanion.protocol.watch.WatchDatabase

class LunarBlePackage : BaseReactPackage() {
  // Storage is kept when React Native reloads.
  private var recorder: ObservationRecorder? = null
  private var database: WatchDatabase? = null

  /** Shared by the modules of one React context, which close it when that context ends. */
  private var core: Pair<ReactApplicationContext, LunarCore>? = null

  @Synchronized
  private fun recorder(context: ReactApplicationContext) =
      recorder ?: ObservationRecorder(context).also { recorder = it }

  @Synchronized
  private fun core(context: ReactApplicationContext): LunarCore {
    core?.let { (owner, core) -> if (owner === context) return core }
    val database = database ?: WatchDatabase(context).also { database = it }
    return LunarCore(context.applicationContext, recorder(context), database).also {
      core = context to it
    }
  }

  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      when (name) {
        LunarBleModule.NAME ->
            LunarBleModule(reactContext, core(reactContext), recorder(reactContext))
        LunarWatchModule.NAME -> LunarWatchModule(reactContext, core(reactContext))
        LunarObservationsModule.NAME ->
            LunarObservationsModule(reactContext, recorder(reactContext))
        else -> null
      }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
        info(LunarBleModule.NAME, LunarBleModule::class.java),
        info(LunarWatchModule.NAME, LunarWatchModule::class.java),
        info(LunarObservationsModule.NAME, LunarObservationsModule::class.java),
    )
  }

  private fun info(name: String, type: Class<out NativeModule>) =
      name to
          ReactModuleInfo(
              name = name,
              className = type.name,
              canOverrideExistingModule = false,
              needsEagerInit = false,
              isCxxModule = false,
              isTurboModule = true,
          )
}
