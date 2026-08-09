// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { resolveIndicatorApplyPath } from './indicator-pane-apply-path';
import type { OhlcCandle } from '../load/chart.service';
import { ohlcCandlesFingerprint } from '../price/price-candle-series.cache';
import { minMaxClamped, minMaxOf, filterByTimeRange } from './indicator-minmax';
import { RSI_INDICATOR_RECIPE } from './indicator-pane-recipes';

function candle(
  openTime: number,
  close = 100,
  overrides: Partial<OhlcCandle> = {},
): OhlcCandle {
  return {
    open_time: openTime,
    open: close,
    high: close,
    low: close,
    close,
    volume: 1,
    ...overrides,
  };
}

describe('resolveIndicatorApplyPath', () => {
  it('skips when fingerprint matches and skip is enabled', () => {
    const candles = [candle(1), candle(2)];
    const fp = ohlcCandlesFingerprint(candles);
    expect(
      resolveIndicatorApplyPath({
        candles,
        lastCandles: candles,
        lastFingerprint: fp,
        skipIdenticalFingerprint: true,
        supportsIncremental: true,
      }),
    ).toBe('skipped');
  });

  it('chooses incremental when last bar can update', () => {
    const prev = [candle(1, 10), candle(2, 20)];
    const next = [candle(1, 10), candle(2, 21)];
    expect(
      resolveIndicatorApplyPath({
        candles: next,
        lastCandles: prev,
        lastFingerprint: 'other',
        skipIdenticalFingerprint: true,
        supportsIncremental: true,
      }),
    ).toBe('incremental');
  });

  it('chooses full when history is not an incremental update', () => {
    const prev = [candle(1), candle(2)];
    const next = [candle(10), candle(20)];
    expect(
      resolveIndicatorApplyPath({
        candles: next,
        lastCandles: prev,
        lastFingerprint: 'other',
        skipIdenticalFingerprint: false,
        supportsIncremental: true,
      }),
    ).toBe('full');
  });

  it('chooses full when incremental unsupported', () => {
    const prev = [candle(1, 10), candle(2, 20)];
    const next = [candle(1, 10), candle(2, 21)];
    expect(
      resolveIndicatorApplyPath({
        candles: next,
        lastCandles: prev,
        lastFingerprint: 'other',
        skipIdenticalFingerprint: false,
        supportsIncremental: false,
      }),
    ).toBe('full');
  });
});

describe('indicator minmax helpers', () => {
  it('clamps RSI-style scale', () => {
    expect(minMaxClamped([10, 90], 0, 100)).toEqual({ min: 0, max: 100 });
    expect(minMaxClamped([-5, 105], 0, 100)).toEqual({ min: -5, max: 105 });
  });

  it('filters by time range', () => {
    const pts = [
      { time: 1, value: 1 },
      { time: 5, value: 5 },
      { time: 9, value: 9 },
    ];
    expect(filterByTimeRange(pts, 4, 6).map((p) => p.value)).toEqual([5]);
    expect(minMaxOf([])).toEqual({ min: 0, max: 0 });
  });
});

describe('RSI_INDICATOR_RECIPE', () => {
  it('exposes pane identity and scale helpers', () => {
    expect(RSI_INDICATOR_RECIPE.pane).toBe('rsi');
    expect(RSI_INDICATOR_RECIPE.chartKey).toBe('rsi');
    expect(RSI_INDICATOR_RECIPE.skipIdenticalFingerprint).toBe(true);
    const empty = RSI_INDICATOR_RECIPE.getFullMinMax([], []);
    expect(empty.min).toBe(10);
    expect(empty.max).toBe(90);
    expect(
      RSI_INDICATOR_RECIPE.hasScaleData([{ time: 1, value: 50 }], []),
    ).toBe(true);
  });
});
