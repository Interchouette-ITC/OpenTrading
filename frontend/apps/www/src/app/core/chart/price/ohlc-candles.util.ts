// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../load/chart.service';

/** Keeps the last candle for each open_time; returns input when already unique. */
export function dedupeOhlcCandlesByOpenTime(
  candles: OhlcCandle[],
): OhlcCandle[] {
  if (candles.length <= 1) {
    return candles;
  }
  const result: OhlcCandle[] = [];
  for (const candle of candles) {
    const last = result[result.length - 1];
    if (last != null && last.open_time === candle.open_time) {
      result[result.length - 1] = candle;
    } else {
      result.push(candle);
    }
  }
  return result.length === candles.length ? candles : result;
}
