// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { CHART_RIGHT_OFFSET_BARS } from '../../constants/chart.constants';
import { buildLiveEdgeLogicalRange } from './chart-viewport-carry.util';
import {
  assertPricePlacementInvariants,
  isLiveEdgeLogicalPlacement,
  isValidLogicalPlacement,
  seriesLengthMatchesCandleCount,
} from './chart-placement.util';

describe('chart-placement.util', () => {
  it('isValidLogicalPlacement requires finite positive span', () => {
    expect(isValidLogicalPlacement(null)).toBe(false);
    expect(isValidLogicalPlacement({ from: 0, to: 0 })).toBe(false);
    expect(isValidLogicalPlacement({ from: 10, to: 5 })).toBe(false);
    expect(isValidLogicalPlacement({ from: NaN, to: 10 })).toBe(false);
    expect(isValidLogicalPlacement({ from: 0, to: 50 })).toBe(true);
  });

  it('seriesLengthMatchesCandleCount requires equal non-negative integers', () => {
    expect(seriesLengthMatchesCandleCount(null, 10)).toBe(false);
    expect(seriesLengthMatchesCandleCount(10.5, 10)).toBe(false);
    expect(seriesLengthMatchesCandleCount(9, 10)).toBe(false);
    expect(seriesLengthMatchesCandleCount(10, 10)).toBe(true);
    expect(seriesLengthMatchesCandleCount(0, 0)).toBe(true);
  });

  it('isLiveEdgeLogicalPlacement pins to lastIndex + rightOffset', () => {
    const candleCount = 100;
    const range = buildLiveEdgeLogicalRange(
      candleCount,
      CHART_RIGHT_OFFSET_BARS,
      50,
    );
    expect(range).not.toBeNull();
    expect(
      isLiveEdgeLogicalPlacement(range, candleCount, CHART_RIGHT_OFFSET_BARS),
    ).toBe(true);
    expect(isLiveEdgeLogicalPlacement(range, candleCount, 0)).toBe(false);
    expect(
      isLiveEdgeLogicalPlacement({ from: 0, to: 50 }, candleCount, 10),
    ).toBe(false);
  });

  it('assertPricePlacementInvariants passes live-edge Price pane contract', () => {
    const candleCount = 200;
    const rightOffsetBars = CHART_RIGHT_OFFSET_BARS;
    const logicalRange = buildLiveEdgeLogicalRange(
      candleCount,
      rightOffsetBars,
      80,
    );
    expect(() =>
      assertPricePlacementInvariants({
        logicalRange,
        candleCount,
        seriesLength: candleCount,
        rightOffsetBars,
        requireLiveEdge: true,
      }),
    ).not.toThrow();
  });

  it('assertPricePlacementInvariants throws on series/candle mismatch', () => {
    expect(() =>
      assertPricePlacementInvariants({
        logicalRange: { from: 0, to: 50 },
        candleCount: 100,
        seriesLength: 99,
      }),
    ).toThrow(/seriesLength/);
  });
});
