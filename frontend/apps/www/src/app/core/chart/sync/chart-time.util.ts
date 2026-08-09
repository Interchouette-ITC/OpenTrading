// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { MS_PER_SEC } from '../../constants/chart.constants';

/** Converts candle open_time (ms) to UTC seconds for chart time axis. */
export function openTimeMsToUtcTimestamp(openTimeMs: number): number {
  return Math.floor(openTimeMs / MS_PER_SEC);
}

/** Bar duration (seconds) inferred from the last two candles. */
export function candleBarIntervalSec(candles: { open_time: number }[]): number {
  if (candles.length < 2) {
    return 60;
  }
  const last = candles[candles.length - 1].open_time;
  const prev = candles[candles.length - 2].open_time;
  return Math.max(1, Math.round((last - prev) / MS_PER_SEC));
}
