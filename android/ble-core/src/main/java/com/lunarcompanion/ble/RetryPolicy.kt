package com.lunarcompanion.ble

/** Exponential backoff with a bounded number of attempts. */
internal class RetryPolicy(
    val maxAttempts: Int,
    private val baseDelayMs: Long = 1_000,
    private val maxDelayMs: Long = 30_000,
) {
  /** Delay before the given retry (1-based), or null when retries are used up. */
  fun delayFor(attempt: Int): Long? {
    require(attempt >= 1)
    if (attempt > maxAttempts) return null
    return (baseDelayMs shl (attempt - 1).coerceAtMost(20)).coerceAtMost(maxDelayMs)
  }
}
