// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { dedupeOhlcCandlesByOpenTime } from './ohlc-candles.util';
import type { OhlcCandle } from '../load/chart.service';

function candle(openTime: number): OhlcCandle {
  return {
    open_time: openTime,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
    volume: 10,
  };
}

describe('ohlc-candles.util', () => {
  it('dedupeOhlcCandlesByOpenTime keeps the last row per open_time', () => {
    const input = [candle(1), candle(2), candle(2), candle(3)];
    const deduped = dedupeOhlcCandlesByOpenTime(input);
    expect(deduped).toHaveLength(3);
    expect(deduped[1].open_time).toBe(2);
  });
});
