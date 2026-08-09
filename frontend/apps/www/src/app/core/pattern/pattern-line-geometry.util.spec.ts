// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  computeBoundaryExitPoint,
  extendTrendlinesToExitBar,
  refinePatternShapeLines,
  refitChannelBoundaryLines,
  snapPatternShapeLines,
} from './pattern-line-geometry.util';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';

function candle(index: number, high: number, low: number): OhlcCandle {
  return {
    open_time: index * 3_600_000,
    open: (high + low) / 2,
    high,
    low,
    close: (high + low) / 2,
    volume: 1,
  };
}

describe('snapPatternShapeLines', () => {
  it('snaps off-scale vision prices onto candle highs and lows', () => {
    const candles = Array.from({ length: 50 }, (_, index) =>
      candle(index + 400, 97_000 + index, 96_500 + index),
    );
    const lines: PatternTrendlineOverlay[] = [
      {
        label: 'upper_trendline',
        fromTime: 0,
        fromPrice: 60_000,
        toTime: 16,
        toPrice: 60_000,
      },
      {
        label: 'lower_trendline',
        fromTime: 0,
        fromPrice: 58_500,
        toTime: 16,
        toPrice: 59_500,
      },
    ];
    const snapped = snapPatternShapeLines(lines, candles, {
      barOffset: 400,
      barCount: 50,
    });
    expect(snapped[0].fromPrice).toBeGreaterThan(96_000);
    expect(snapped[1].fromPrice).toBeGreaterThan(96_000);
  });
});

describe('refinePatternShapeLines', () => {
  it('nudges endpoints onto nearby swing highs and lows', () => {
    const candles = Array.from({ length: 20 }, (_, index) =>
      candle(index, 100 - index, 90 - index),
    );
    const lines: PatternTrendlineOverlay[] = [
      {
        label: 'upper_trendline',
        fromTime: 5,
        fromPrice: 95,
        toTime: 15,
        toPrice: 85,
      },
    ];
    const refined = refinePatternShapeLines(lines, candles, {
      barOffset: 0,
      barCount: 20,
    });
    expect(refined[0].fromPrice).toBe(candles[5].high);
    expect(refined[0].toPrice).toBe(candles[15].high);
    expect(refined[0].fromTime).toBe(5);
    expect(refined[0].toTime).toBe(15);
  });

  it('preserves vision endpoints when candles are unavailable', () => {
    const lines: PatternTrendlineOverlay[] = [
      {
        label: 'upper',
        fromTime: 10,
        fromPrice: 68_000,
        toTime: 90,
        toPrice: 62_000,
      },
    ];
    const refined = refinePatternShapeLines(lines, [], {
      barOffset: 0,
      barCount: 100,
    });
    expect(refined[0].fromTime).toBe(10);
    expect(refined[0].toTime).toBe(90);
  });
});

describe('computeBoundaryExitPoint', () => {
  it('finds the most recent close crossing when scanning backward', () => {
    const candles = Array.from({ length: 10 }, (_, index) => {
      const high = index < 8 ? 100 : 110;
      const low = 90;
      const close = index === 8 ? 108 : 95;
      return { ...candle(index, high, low), close };
    });
    const lines: PatternTrendlineOverlay[] = [
      {
        label: 'upper_trendline',
        fromTime: 0,
        fromPrice: 100,
        toTime: 9,
        toPrice: 100,
      },
      {
        label: 'lower_trendline',
        fromTime: 0,
        fromPrice: 90,
        toTime: 9,
        toPrice: 90,
      },
    ];
    const point = computeBoundaryExitPoint(
      lines,
      candles,
      'bullish',
      0,
      7,
      { barOffset: 0, barCount: 10 },
      'up',
    );
    expect(point?.barIndex).toBe(8);
  });

  it('anchors pending exit on the last visible bar when no boundary cross exists', () => {
    const candles = Array.from({ length: 20 }, (_, index) =>
      candle(index, 102, 98),
    );
    const lines: PatternTrendlineOverlay[] = [
      {
        label: 'upper_trendline',
        fromTime: 0,
        fromPrice: 105,
        toTime: 19,
        toPrice: 106,
      },
      {
        label: 'lower_trendline',
        fromTime: 0,
        fromPrice: 95,
        toTime: 19,
        toPrice: 96,
      },
    ];
    const point = computeBoundaryExitPoint(
      lines,
      candles,
      'bearish',
      5,
      12,
      { barOffset: 0, barCount: 20 },
      'down',
    );
    expect(point?.barIndex).toBe(19);
  });
});

describe('refitChannelBoundaryLines', () => {
  it('re-anchors lower trendline onto flag swing lows', () => {
    const candles = Array.from({ length: 30 }, (_, index) => {
      const inFlag = index >= 10;
      const trough = index === 14 || index === 24;
      const high = inFlag ? 102 + (index - 10) * 0.4 : 104;
      const low = trough ? 96 : inFlag ? 99 : 100;
      return candle(index, high, low);
    });
    const lines: PatternTrendlineOverlay[] = [
      {
        label: 'upper',
        fromTime: 10,
        fromPrice: 102,
        toTime: 25,
        toPrice: 104,
      },
      {
        label: 'lower',
        fromTime: 10,
        fromPrice: 99,
        toTime: 25,
        toPrice: 101,
      },
    ];
    const refitted = refitChannelBoundaryLines(lines, candles, {
      barOffset: 0,
      barCount: 30,
    });
    expect(refitted[1].fromTime).toBe(14);
    expect(refitted[1].toTime).toBe(24);
    expect(refitted[1].fromPrice).toBe(96);
    expect(refitted[1].toPrice).toBe(96);
  });
});

describe('extendTrendlinesToExitBar', () => {
  it('extends both boundaries to the exit bar with interpolated prices', () => {
    const lines: PatternTrendlineOverlay[] = [
      {
        label: 'upper',
        fromTime: 10,
        fromPrice: 62_000,
        toTime: 70,
        toPrice: 63_000,
      },
      {
        label: 'lower',
        fromTime: 10,
        fromPrice: 61_000,
        toTime: 70,
        toPrice: 61_500,
      },
    ];
    const extended = extendTrendlinesToExitBar(lines, 79, [], {
      barOffset: 0,
      barCount: 80,
    });
    expect(extended[0].toTime).toBe(79);
    expect(extended[1].toTime).toBe(79);
    expect(extended[0].toPrice).toBeGreaterThan(extended[1].toPrice);
  });
});
