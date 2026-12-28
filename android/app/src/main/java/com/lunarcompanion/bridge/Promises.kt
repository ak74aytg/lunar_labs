package com.lunarcompanion.bridge

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.lunarcompanion.ble.BleException

internal fun Promise.unit(): (Result<Unit>) -> Unit = settle { null }

internal fun <T> Promise.settle(convert: (T) -> Any?): (Result<T>) -> Unit = { result ->
  result.fold(
      { resolve(convert(it)) },
      { error ->
        val code = (error as? BleException)?.code?.name ?: "UNEXPECTED"
        reject(code, error.message ?: error.toString(), error)
      },
  )
}

internal fun <T> List<T>.toArray(convert: (T) -> WritableMap): WritableArray =
    Arguments.createArray().also { array -> forEach { array.pushMap(convert(it)) } }
