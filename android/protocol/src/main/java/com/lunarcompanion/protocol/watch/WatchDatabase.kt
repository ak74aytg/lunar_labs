package com.lunarcompanion.protocol.watch

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import java.time.LocalDate
import java.time.LocalDateTime

/** A device this app was connected to before. */
data class ConnectedDevice(
    val address: String,
    val name: String?,
    val connections: Int,
    /** Null for a watch paired before the app started to count. */
    val lastConnectedMs: Long?,
)

/** SQLite storage of pairings, measurements and earlier connections. Safe to use from any thread. */
class WatchDatabase internal constructor(context: Context, name: String?) :
    SQLiteOpenHelper(context, name, null, 2), WatchStore {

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
    createConnections(db)
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
    if (oldVersion < 2) {
      createConnections(db)
      // Watches that are already paired should not have to be searched for again either.
      db.rawQuery("SELECT address, info FROM pairings", null).use {
        while (it.moveToNext()) {
          val row = ContentValues()
          row.put("address", it.getString(0))
          row.put("name", DeviceInfo.decode(it.getBlob(1)).name.ifBlank { null })
          row.put("connections", 1)
          db.insertOrThrow("connections", null, row)
        }
      }
    }
  }

  private fun createConnections(db: SQLiteDatabase) =
      db.execSQL(
          """
          CREATE TABLE connections (
            address TEXT PRIMARY KEY NOT NULL,
            name TEXT,
            connections INTEGER NOT NULL,
            last_ms INTEGER
          )
          """
      )

  /** Counts one more connection the user made to a device. */
  fun countConnection(address: String, name: String?, atMs: Long) {
    val before = connectedDevice(address)
    val row = ContentValues()
    row.put("address", address)
    row.put("name", name ?: before?.name)
    row.put("connections", (before?.connections ?: 0) + 1)
    row.put("last_ms", atMs)
    writableDatabase.replaceOrThrow("connections", null, row)
  }

  /** The devices this app was connected to, starting with the one connected most often. */
  fun connectedDevices(): List<ConnectedDevice> =
      readableDatabase
          .rawQuery(
              "SELECT address, name, connections, last_ms FROM connections " +
                  "ORDER BY connections DESC, last_ms DESC",
              null,
          )
          .use {
            buildList {
              while (it.moveToNext()) {
                add(
                    ConnectedDevice(
                        address = it.getString(0),
                        name = it.getString(1),
                        connections = it.getInt(2),
                        lastConnectedMs = if (it.isNull(3)) null else it.getLong(3),
                    )
                )
              }
            }
          }

  fun connectedDevice(address: String): ConnectedDevice? =
      connectedDevices().firstOrNull { it.address == address }

  /** Takes a device off the list. Its pairing and measurements are kept. */
  fun forgetConnections(address: String) {
    writableDatabase.delete("connections", "address = ?", arrayOf(address))
  }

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
