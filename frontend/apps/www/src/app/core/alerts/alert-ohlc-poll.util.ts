// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { apiIntervalDurationMs } from './alert-bar-time.util';

/** Mirrors backend mid-bar `ohlc_refresh_interval_for` in `api/src/constants.rs`. */
export function ohlcPollIntervalMsForInterval(interval: string): number {
  const normalized = interval.trim().toLowerCase();
  if (['1m', '3m', '5m', '15m'].includes(normalized)) {
    return 20_000;
  }
  if (['8h', '12h', '1d'].includes(normalized)) {
    return 300_000;
  }
  if (normalized === '1w' || interval === '1M' || interval === '3M') {
    return 900_000;
  }
  return 60_000;
}

/** Mirrors backend `OHLC_CLOSE_SETTLE`. */
export const OHLC_CLOSE_SETTLE_MS = 1_000;

/** Mirrors backend `OHLC_CLOSE_RETRY`. */
export const OHLC_CLOSE_RETRY_MS = 500;

/** Mirrors backend `OHLC_CLOSE_RETRY_BUDGET`. */
export const OHLC_CLOSE_RETRY_BUDGET_MS = 8_000;

/**
 * Ms until the next bar-close OHLC fetch (close + settle).
 * Falls back to the mid-bar poll period when the interval has no epoch-aligned length.
 */
export function msUntilOhlcCloseFetch(
  interval: string,
  nowMs: number = Date.now(),
): number {
  const barMs = apiIntervalDurationMs(interval);
  if (
    barMs == null ||
    barMs > 86_400_000 ||
    interval === '1w' ||
    interval === '1M' ||
    interval === '3M'
  ) {
    return ohlcPollIntervalMsForInterval(interval);
  }
  const rem = nowMs % barMs;
  const untilCloseMs = rem === 0 ? 0 : barMs - rem;
  return untilCloseMs + OHLC_CLOSE_SETTLE_MS;
}

/** Expected forming-bar open_time (ms) for the bar that contains `nowMs`. */
export function expectedFormingOpenTimeMs(
  interval: string,
  nowMs: number = Date.now(),
): number | null {
  const barMs = apiIntervalDurationMs(interval);
  if (
    barMs == null ||
    barMs > 86_400_000 ||
    interval === '1w' ||
    interval === '1M' ||
    interval === '3M'
  ) {
    return null;
  }
  return Math.floor(nowMs / barMs) * barMs;
}
