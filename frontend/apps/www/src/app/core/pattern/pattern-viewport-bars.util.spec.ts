// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import {
  absoluteToVisionBarIndex,
  channelLinesNeedCandleAnchor,
  clampTrendlineVisionEndpoints,
  resolveLastCandleAbsoluteIndex,
  resolveLastCandleVisionIndex,
} from './pattern-viewport-bars.util';

describe('pattern-viewport-bars.util', () => {
  const candles = Array.from({ length: 100 }, (_, index) => ({
    open_time: index * 3_600_000,
    open: 60_000,
    high: 61_000,
    low: 59_000,
    close: 60_500,
    volume: 1,
  }));

  it('resolves last candle vision index from viewport metadata', () => {
    expect(
      resolveLastCandleVisionIndex(candles, {
        barOffset: 0,
        barCount: 115,
        lastCandleIndex: 99,
      }),
    ).toBe(99);
  });

  it('resolves last candle absolute index before future whitespace when candles grew', () => {
    const grownCandles = Array.from({ length: 150 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 60_000,
      high: 61_000,
      low: 59_000,
      close: 60_500,
      volume: 1,
    }));
    expect(
      resolveLastCandleAbsoluteIndex(grownCandles, {
        barOffset: 0,
        barCount: 115,
        lastCandleIndex: 99,
      }),
    ).toBe(99);
  });

  it('flags channel lines that sit entirely in future whitespace', () => {
    expect(
      channelLinesNeedCandleAnchor(
        [
          {
            fromTime: 105,
            toTime: 112,
            fromPrice: 1,
            toPrice: 2,
            label: 'u',
          },
          {
            fromTime: 105,
            toTime: 112,
            fromPrice: 0,
            toPrice: 1,
            label: 'l',
          },
        ] as PatternTrendlineOverlay[],
        99,
        { start: 40, end: 99 },
      ),
    ).toBe(true);
  });

  it('clamps sloped trendline endpoints to the last candle', () => {
    const clamped = clampTrendlineVisionEndpoints(
      {
        label: 'upper',
        fromTime: 70,
        fromPrice: 62_000,
        toTime: 110,
        toPrice: 63_000,
      },
      99,
    );
    expect(clamped.toTime).toBe(99);
    expect(clamped.toPrice).toBeCloseTo(62_725, 0);
  });

  it('maps absolute bars to vision indices', () => {
    expect(
      absoluteToVisionBarIndex(419, { barOffset: 400, barCount: 80 }),
    ).toBe(19);
  });
});
