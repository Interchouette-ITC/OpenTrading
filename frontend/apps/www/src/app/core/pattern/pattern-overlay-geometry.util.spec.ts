// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  resolvePatternOverlayGeometry,
  resolveZoneEndBar,
} from './pattern-overlay-geometry.util';
import type { OhlcCandle } from '../chart/load/chart.service';

function candle(index: number, close: number): OhlcCandle {
  return {
    open_time: index * 3_600_000,
    open: close,
    high: close + 100,
    low: close - 100,
    close,
    volume: 1,
  };
}

describe('pattern-overlay-geometry.util', () => {
  const candles = Array.from({ length: 80 }, (_, index) =>
    candle(index, index < 70 ? 61_500 : 62_800),
  );

  it('refits bear flag lines from future whitespace onto recent candles', () => {
    const candles = Array.from({ length: 100 }, (_, index) => {
      const base = index < 60 ? 64_000 - (index - 50) * 80 : 62_800;
      const wave = index >= 70 ? Math.sin((index - 70) * 0.8) * 250 : 0;
      const close = base + wave;
      return {
        open_time: index * 3_600_000,
        open: close,
        high: close + 120,
        low: close - 120,
        close,
        volume: 1,
      };
    });
    const geometry = resolvePatternOverlayGeometry({
      pattern: {
        id: 'bear_flag',
        name: 'Bear Flag',
        bias: 'bearish',
        breakout_direction: 'down',
        start_time: 105,
        end_time: 112,
        targets: [60_000],
      },
      rawTrendlines: [
        {
          label: 'upper',
          fromTime: 105,
          fromPrice: 63_000,
          toTime: 112,
          toPrice: 63_500,
        },
        {
          label: 'lower',
          fromTime: 105,
          fromPrice: 62_000,
          toTime: 112,
          toPrice: 62_300,
        },
      ],
      candles,
      viewport: { barOffset: 0, barCount: 115, lastCandleIndex: 99 },
    });
    expect(geometry.paintableTrendlines).toHaveLength(2);
    for (const line of geometry.paintableTrendlines) {
      expect(line.toTime).toBeLessThanOrEqual(99);
      expect(line.fromTime).toBeLessThanOrEqual(99);
    }
    expect(geometry.exitPoint?.barIndex).toBe(99);
  });

  it('extends bear flag boundaries to the exit bar', () => {
    const geometry = resolvePatternOverlayGeometry({
      pattern: {
        id: 'bear_flag',
        name: 'Bear Flag',
        bias: 'bearish',
        breakout_direction: 'down',
        start_time: 40,
        end_time: 65,
        targets: [60_000],
      },
      rawTrendlines: [
        {
          label: 'upper',
          fromTime: 45,
          fromPrice: 63_000,
          toTime: 65,
          toPrice: 63_500,
        },
        {
          label: 'lower',
          fromTime: 45,
          fromPrice: 62_000,
          toTime: 65,
          toPrice: 62_300,
        },
      ],
      candles,
      viewport: { barOffset: 0, barCount: 80 },
    });
    expect(geometry.paintableTrendlines).toHaveLength(2);
    expect(geometry.exitPoint?.barIndex).toBe(79);
    for (const line of geometry.paintableTrendlines) {
      expect(line.toTime).toBeGreaterThanOrEqual(65);
    }
  });

  it('normalizes exit to last candle even when price crossed earlier', () => {
    const geometry = resolvePatternOverlayGeometry({
      pattern: {
        id: 'bear_flag',
        name: 'Bear Flag',
        bias: 'bearish',
        breakout_direction: 'down',
        start_time: 40,
        end_time: 65,
        targets: [60_000],
      },
      rawTrendlines: [
        {
          label: 'upper',
          fromTime: 45,
          fromPrice: 63_000,
          toTime: 65,
          toPrice: 63_500,
        },
        {
          label: 'lower',
          fromTime: 45,
          fromPrice: 62_000,
          toTime: 65,
          toPrice: 62_300,
        },
      ],
      candles,
      viewport: { barOffset: 0, barCount: 80, lastCandleIndex: 79 },
    });
    expect(geometry.exitPoint?.barIndex).toBe(79);
    expect(geometry.exitPoint?.price).toBeLessThan(63_500);
    expect(geometry.exitPoint?.price).toBeGreaterThan(61_000);
  });

  it('extends double top neckline to the structure exit bar', () => {
    const geometry = resolvePatternOverlayGeometry({
      pattern: {
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
        levels: [{ label: 'neckline', price: 61_000 }],
        breakout_direction: 'down',
        start_time: 10,
      },
      rawTrendlines: [
        {
          label: 'peak_1',
          fromTime: 20,
          fromPrice: 64_000,
          toTime: 20,
          toPrice: 64_000,
        },
      ],
      candles,
      viewport: { barOffset: 0, barCount: 80 },
    });
    expect(geometry.paintableTrendlines).toHaveLength(1);
    expect(geometry.paintableTrendlines[0].label).toBe('neckline');
    expect(geometry.paintableTrendlines[0].toTime).toBe(79);
    expect(geometry.exitPoint?.barIndex).toBe(79);
    expect(geometry.exitPoint?.price).toBe(61_000);
  });

  it('applies boundary exit and extension for fallback family', () => {
    const geometry = resolvePatternOverlayGeometry({
      pattern: {
        id: 'unknown_shape',
        name: 'Unknown',
        bias: 'bullish',
        breakout_direction: 'up',
      },
      rawTrendlines: [
        {
          label: 'upper',
          fromTime: 10,
          fromPrice: 60_000,
          toTime: 50,
          toPrice: 61_000,
        },
        {
          label: 'lower',
          fromTime: 10,
          fromPrice: 59_000,
          toTime: 50,
          toPrice: 59_500,
        },
      ],
      candles,
      viewport: { barOffset: 0, barCount: 80 },
    });
    expect(geometry.family).toBe('fallback');
    expect(geometry.paintableTrendlines).toHaveLength(2);
    expect(geometry.exitPoint).not.toBeNull();
    expect(geometry.paintableTrendlines[0].toTime).toBe(79);
  });

  it('resolveZoneEndBar prefers the rightmost bar', () => {
    expect(resolveZoneEndBar(60, 75)).toBe(75);
    expect(resolveZoneEndBar(undefined, 70)).toBe(70);
    expect(resolveZoneEndBar(55, undefined)).toBe(55);
  });

  it('normalizes falling wedge exit to the last candle', () => {
    const candles = Array.from({ length: 100 }, (_, index) => {
      const close =
        index < 70 ? 64_000 - index * 20 : 63_000 + (index - 70) * 15;
      return {
        open_time: index * 3_600_000,
        open: close,
        high: close + 200,
        low: close - 200,
        close,
        volume: 1,
      };
    });
    const geometry = resolvePatternOverlayGeometry({
      pattern: {
        id: 'falling_wedge_reversal',
        name: 'Falling Wedge (Reversal)',
        bias: 'bullish',
        breakout_direction: 'up',
        start_time: 20,
        end_time: 80,
        targets: [75_000],
        invalidation: 62_000,
      },
      rawTrendlines: [
        {
          label: 'upper',
          fromTime: 20,
          fromPrice: 72_000,
          toTime: 80,
          toPrice: 66_000,
        },
        {
          label: 'lower',
          fromTime: 20,
          fromPrice: 65_000,
          toTime: 80,
          toPrice: 62_500,
        },
      ],
      candles,
      viewport: { barOffset: 0, barCount: 115, lastCandleIndex: 99 },
    });
    expect(geometry.exitPoint?.barIndex).toBe(99);
    expect(geometry.paintableTrendlines).toHaveLength(2);
  });
});
