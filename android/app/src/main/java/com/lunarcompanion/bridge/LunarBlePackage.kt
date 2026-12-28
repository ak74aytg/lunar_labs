package com.lunarcompanion.bridge

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.lunarcompanion.protocol.ObservationRecorder

class LunarBlePackage : BaseReactPackage() {
  /** Shared by both modules, and kept when React Native reloads. */
  private var recorder: ObservationRecorder? = null

  @Synchronized
  private fun recorder(context: ReactApplicationContext) =
      recorder ?: ObservationRecorder(context).also { recorder = it }

  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
      when (name) {
        LunarBleModule.NAME -> LunarBleModule(reactContext, recorder(reactContext))
        LunarObservationsModule.NAME ->
            LunarObservationsModule(reactContext, recorder(reactContext))
        else -> null
      }

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
        info(LunarBleModule.NAME, LunarBleModule::class.java),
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
