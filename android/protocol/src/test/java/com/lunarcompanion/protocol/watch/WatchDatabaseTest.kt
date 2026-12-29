package com.lunarcompanion.protocol.watch

import android.app.Application
import java.time.LocalDate
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], manifest = Config.NONE)
class WatchDatabaseTest {
  private val context: Application = RuntimeEnvironment.getApplication()
  private var database = WatchDatabase(context)

  private val day = LocalDate.of(2026, 12, 29)

  private fun heartRateAt(hour: Int, bpm: Int, on: LocalDate = day) =
      HealthRecord(
          HealthType.HEART_RATE,
          heartRate(HealthRecord.secondsAt(on.atTime(hour, 0)).toInt(), bpm),
      )

  @After fun close() = database.close()

  @Test
  fun `remembers and forgets a pairing`() {
    assertNull(database.pairing("AA"))
    assertNull(database.latestAddress())
    database.savePairing("AA", bytesOf(1, 2))
    database.savePairing("AA", bytesOf(3))
    database.savePairing("BB", bytesOf(4))
    assertArrayEquals(bytesOf(3), database.pairing("AA"))

    database.forgetPairing("AA")
    assertNull(database.pairing("AA"))
    assertArrayEquals(bytesOf(4), database.pairing("BB"))
  }

  @Test
  fun `stores a record once and keeps it after a restart`() {
    val first = listOf(heartRateAt(9, 60), heartRateAt(10, 70))
    assertEquals(2, database.save("AA", first))
    assertEquals(1, database.save("AA", first + heartRateAt(11, 80)))
    assertEquals(0, database.save("AA", emptyList()))

    database.close()
    database = WatchDatabase(context)
    assertEquals(3, database.day("AA", day).heartRate?.count)
  }

  @Test
  fun `keeps records of the same second in the order they came`() {
    val time = HealthRecord.secondsAt(day.atTime(1, 0)).toInt().toBytes(4)
    val sent = listOf(34, 2, 17).map { HealthRecord(HealthType.SLEEP, time + bytesOf(it, 0, 0)) }
    database.save("AA", sent)
    database.save("AA", sent.reversed())

    val found = database.records("AA", day.atStartOfDay(), day.atTime(2, 0))
    assertEquals(listOf(34, 2, 17), found.map { it.bytes[4].toInt() })
  }

  @Test
  fun `keeps watches and days apart`() {
    database.save("AA", listOf(heartRateAt(9, 60), heartRateAt(9, 90, on = day.plusDays(1))))
    database.save("BB", listOf(heartRateAt(9, 120)))

    assertEquals("AA", database.latestAddress())
    assertEquals(60, database.day("AA", day).heartRate?.latest)
    assertEquals(90, database.day("AA", day.plusDays(1)).heartRate?.latest)
    assertEquals(120, database.day("BB", day).heartRate?.latest)
    assertNull(database.day("AA", day.minusDays(1)).heartRate)
  }
}
