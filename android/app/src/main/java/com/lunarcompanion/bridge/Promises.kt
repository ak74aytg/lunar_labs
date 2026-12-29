package com.lunarcompanion.bridge

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.lunarcompanion.ble.BleException
import com.lunarcompanion.protocol.watch.WatchException

internal fun Promise.unit(): (Result<Unit>) -> Unit = settle { null }

internal fun <T> Promise.settle(convert: (T) -> Any?): (Result<T>) -> Unit = { result ->
  result.fold(
      { resolve(convert(it)) },
      { error ->
        val code =
            when (error) {
              is BleException -> error.code.name
              is WatchException -> error.code.name
              else -> "UNEXPECTED"
            }
        reject(code, error.message ?: error.toString(), error)
      },
  )
}

internal fun <T> List<T>.toArray(convert: (T) -> WritableMap): WritableArray =
    Arguments.createArray().also { array -> forEach { array.pushMap(convert(it)) } }
