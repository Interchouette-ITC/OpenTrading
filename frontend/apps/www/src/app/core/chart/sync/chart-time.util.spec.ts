// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { OhlcCandle } from '../load/chart.service';
import {
  candleBarIntervalSec,
  openTimeMsToUtcTimestamp,
} from './chart-time.util';

function candle(openTimeMs: number): OhlcCandle {
  return {
    open_time: openTimeMs,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
    volume: 10,
  };
}

describe('chart-time.util', () => {
  it('candleBarIntervalSec uses the last two candles', () => {
    const candles = [candle(60_000), candle(120_000), candle(180_000)];
    expect(candleBarIntervalSec(candles)).toBe(60);
  });

  it('openTimeMsToUtcTimestamp converts ms to seconds', () => {
    expect(openTimeMsToUtcTimestamp(180_000)).toBe(180);
  });
});
