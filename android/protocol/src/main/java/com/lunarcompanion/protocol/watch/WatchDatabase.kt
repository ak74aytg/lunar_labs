package com.lunarcompanion.protocol.watch

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.time.LocalDate
import java.time.LocalDateTime

/** SQLite storage of pairings and measurements. Safe to use from any thread. */
class WatchDatabase internal constructor(context: Context, name: String?) :
    SQLiteOpenHelper(context, name, null, 1), WatchStore {

  constructor(context: Context) : this(context.applicationContext, "watch.db")

  init {
    // Slower, but a commit survives a crash of the phone. Records may be deleted from the watch
    // as soon as they are stored here.
    setWriteAheadLoggingEnabled(false)
  }

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE pairings (address TEXT PRIMARY KEY NOT NULL, info BLOB NOT NULL)")
    // The watch may send the same record many times.
    db.execSQL(
        """
        CREATE TABLE records (
          address TEXT NOT NULL,
          type TEXT NOT NULL,
          seconds INTEGER NOT NULL,
          value BLOB NOT NULL,
          UNIQUE (seconds, address, type, value)
        )
        """
    )
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

  override fun pairing(address: String): ByteArray? =
      readableDatabase
          .rawQuery("SELECT info FROM pairings WHERE address = ?", arrayOf(address))
          .use { if (it.moveToFirst()) it.getBlob(0) else null }

  override fun savePairing(address: String, info: ByteArray) {
    val row = ContentValues()
    row.put("address", address)
    row.put("info", info)
    writableDatabase.replaceOrThrow("pairings", null, row)
  }

  override fun forgetPairing(address: String) {
    writableDatabase.delete("pairings", "address = ?", arrayOf(address))
  }

  override fun save(address: String, records: List<HealthRecord>): Int {
    val db = writableDatabase
    db.beginTransaction()
    try {
      val added =
          db.compileStatement("INSERT OR IGNORE INTO records VALUES (?, ?, ?, ?)").use { insert ->
            records.sumOf {
              insert.bindString(1, address)
              insert.bindString(2, it.type.name)
              insert.bindLong(3, it.seconds)
              insert.bindBlob(4, it.bytes)
              insert.executeUpdateDelete()
            }
          }
      db.setTransactionSuccessful()
      return added
    } finally {
      db.endTransaction()
    }
  }

  /** The watch that took the latest measurement, or null if there is none. */
  fun latestAddress(): String? =
      readableDatabase
          .rawQuery("SELECT address FROM records ORDER BY seconds DESC LIMIT 1", null)
          .use { if (it.moveToFirst()) it.getString(0) else null }

  fun day(address: String, day: LocalDate): DaySummary =
      DaySummary.of(day, records(address, day))

  fun timeline(address: String, day: LocalDate): DayTimeline =
      DayTimeline.of(day, records(address, day))

  private fun records(address: String, day: LocalDate) =
      records(address, DaySummary.startOf(day), DaySummary.endOf(day))

  /**
   * The records from [from] up to, but not including, [until]. Those of the same second stay in the
   * order in which the watch sent them.
   */
  internal fun records(
      address: String,
      from: LocalDateTime,
      until: LocalDateTime,
  ): List<HealthRecord> =
      readableDatabase
          .rawQuery(
              "SELECT type, value FROM records " +
                  "WHERE address = ? AND seconds >= ? AND seconds < ? ORDER BY seconds, rowid",
              arrayOf(
                  address,
                  HealthRecord.secondsAt(from).toString(),
                  HealthRecord.secondsAt(until).toString(),
              ),
          )
          .use { cursor ->
            buildList {
              while (cursor.moveToNext()) {
                add(HealthRecord(HealthType.valueOf(cursor.getString(0)), cursor.getBlob(1)))
              }
            }
          }
}
