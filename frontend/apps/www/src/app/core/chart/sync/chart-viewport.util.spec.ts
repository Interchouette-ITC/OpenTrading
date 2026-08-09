// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it, vi } from 'vitest';
import {
  chartViewportFromCandles,
  resolvePatternRecoChartViewport,
} from './chart-viewport.util';
import type { OhlcCandle } from '../load/chart.service';
import type { ChartTimeScaleSyncService } from './chart-time-scale-sync.service';

function candle(index: number): OhlcCandle {
  return {
    open_time: index * 3_600_000,
    open: 100,
    high: 110,
    low: 90,
    close: 105,
    volume: 1,
  };
}

describe('resolvePatternRecoChartViewport', () => {
  it('uses pattern-reco pane range when available', () => {
    const candles = Array.from({ length: 100 }, (_, index) => candle(index));
    const sync = {
      getLogicalRangeForSyncId: vi.fn((syncId: string) =>
        syncId === 'section-pattern::price' ? { from: 20, to: 40 } : null,
      ),
      getReferenceCandleLogicalRange: vi.fn(() => ({ from: 0, to: 80 })),
    } as unknown as ChartTimeScaleSyncService;

    const viewport = resolvePatternRecoChartViewport(
      'section-pattern',
      candles,
      sync,
    );
    expect(viewport).toEqual({
      bar_offset: 20,
      bar_count: 20,
      last_candle_index: 19,
      price_low: 90,
      price_high: 110,
    });
    expect(sync.getLogicalRangeForSyncId).toHaveBeenCalledWith(
      'section-pattern::price',
    );
  });

  it('falls back to reference range when pane range is missing', () => {
    const candles = Array.from({ length: 50 }, (_, index) => candle(index));
    const sync = {
      getLogicalRangeForSyncId: vi.fn(() => null),
      getReferenceCandleLogicalRange: vi.fn(() => ({ from: 5, to: 15 })),
    } as unknown as ChartTimeScaleSyncService;

    const viewport = resolvePatternRecoChartViewport(
      'section-pattern',
      candles,
      sync,
    );
    expect(viewport?.bar_offset).toBe(5);
    expect(viewport?.bar_count).toBe(10);
  });
});

describe('chartViewportFromCandles', () => {
  it('returns null for empty candles', () => {
    expect(chartViewportFromCandles([], { from: 0, to: 10 })).toBeNull();
  });

  it('includes future whitespace in bar_count and tracks last candle index', () => {
    const candles = Array.from({ length: 100 }, (_, index) => candle(index));
    const viewport = chartViewportFromCandles(candles, { from: 0, to: 115 });
    expect(viewport).toEqual({
      bar_offset: 0,
      bar_count: 115,
      last_candle_index: 99,
      price_low: 90,
      price_high: 110,
    });
  });
});
