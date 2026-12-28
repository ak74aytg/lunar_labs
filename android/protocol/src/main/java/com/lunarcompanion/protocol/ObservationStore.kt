package com.lunarcompanion.protocol

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.io.File
import org.json.JSONObject

/** SQLite storage of observations. Not thread-safe: [ObservationRecorder] confines it. */
internal class ObservationStore(context: Context, name: String? = "observations.db") :
    SQLiteOpenHelper(context, name, null, 1) {

  override fun onCreate(db: SQLiteDatabase) =
      db.execSQL(
          """
          CREATE TABLE observations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            at_ms INTEGER NOT NULL,
            kind TEXT NOT NULL,
            device TEXT,
            characteristic_id TEXT,
            value BLOB,
            text TEXT
          )
          """
      )

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

  fun add(
      atMs: Long,
      kind: ObservationKind,
      device: String?,
      characteristicId: String? = null,
      value: ByteArray? = null,
      text: String? = null,
  ) {
    writableDatabase.insertOrThrow(
        "observations",
        null,
        ContentValues().apply {
          put("at_ms", atMs)
          put("kind", kind.name)
          put("device", device)
          put("characteristic_id", characteristicId)
          put("value", value)
          put("text", text)
        },
    )
  }

  fun count(): Long =
      readableDatabase.rawQuery("SELECT COUNT(*) FROM observations", null).use {
        it.moveToFirst()
        it.getLong(0)
      }

  fun latest(limit: Int): List<Observation> =
      readableDatabase
          .rawQuery("SELECT * FROM observations ORDER BY id DESC LIMIT $limit", null)
          .use { cursor -> generateSequence { cursor.next() }.toList() }

  fun clear() {
    writableDatabase.delete("observations", null, null)
  }

  /** Writes one JSON object per line, oldest first. */
  fun exportTo(file: File) {
    file.bufferedWriter().use { out ->
      readableDatabase.rawQuery("SELECT * FROM observations ORDER BY id", null).use { cursor ->
        generateSequence { cursor.next() }
            .forEach {
              // JSONObject leaves out keys whose value is null.
              val line =
                  JSONObject()
                      .put("id", it.id)
                      .put("atMs", it.atMs)
                      .put("kind", it.kind.name)
                      .put("device", it.device)
                      .put("characteristicId", it.characteristicId)
                      .put("hex", it.value?.toHex())
                      .put("text", it.text)
              out.write(line.toString())
              out.newLine()
            }
      }
    }
  }

  private fun Cursor.next(): Observation? {
    if (!moveToNext()) return null
    fun column(name: String) = getColumnIndexOrThrow(name)
    return Observation(
        id = getLong(column("id")),
        atMs = getLong(column("at_ms")),
        kind = ObservationKind.valueOf(getString(column("kind"))),
        device = getString(column("device")),
        characteristicId = getString(column("characteristic_id")),
        value = getBlob(column("value")),
        text = getString(column("text")),
    )
  }
}
