// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { OhlcCandle } from '../load/chart.service';
import {
  ohlcCandlesFingerprint,
} from './price-candle-series.cache';

function candle(overrides: Partial<OhlcCandle> = {}): OhlcCandle {
  return {
    open_time: 1_000,
    open: 100,
    high: 110,
    low: 90,
    close: 105,
    volume: 1,
    ...overrides,
  };
}

describe('price-candle-series.cache', () => {
  it('changes fingerprint on last-candle tick', () => {
    const base = [candle({ open_time: 1_000 }), candle({ open_time: 2_000 })];
    const ticked = [
      base[0],
      candle({ open_time: 2_000, close: 106, high: 111 }),
    ];
    expect(ohlcCandlesFingerprint(base)).not.toBe(
      ohlcCandlesFingerprint(ticked),
    );
  });

});
