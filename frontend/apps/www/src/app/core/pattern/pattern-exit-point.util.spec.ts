// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  computeReversalExitPoint,
  findPatternLevelByNeedles,
  findReversalCenterSwing,
  patternExitStructurePrice,
  patternStructureLevelPrice,
  patternZoneFloorPrice,
  reversalSwingRespectsStructure,
} from './pattern-exit-point.util';

describe('pattern-exit-point', () => {
  const candles = Array.from({ length: 100 }, (_, index) => {
    const close =
      index < 70 ? 62_000 : index < 90 ? 61_500 : index < 95 ? 60_800 : 59_500;
    return {
      open_time: index * 3_600_000,
      open: close,
      high: close + 200,
      low: close - 200,
      close,
      volume: 1,
    };
  });

  it('resolves neckline from horizontal pattern lines', () => {
    const pattern = {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      lines: [
        {
          label: 'neckline',
          fromTime: 10,
          fromPrice: 62_000,
          toTime: 80,
          toPrice: 62_000,
        },
      ],
    };
    expect(findPatternLevelByNeedles(pattern, ['neckline'])).toBe(62_000);
    expect(patternZoneFloorPrice(pattern)).toBe(62_000);
  });

  it('finds the center swing between two reversal anchors', () => {
    const swing = findReversalCenterSwing(candles, 55, 75, true);
    expect(swing?.barIndex).toBeGreaterThanOrEqual(55);
    expect(swing?.barIndex).toBeLessThanOrEqual(75);
  });

  it('anchors exit on neckline breakout for double top', () => {
    const candles = Array.from({ length: 20 }, (_, index) => ({
      open_time: index * 1_000,
      open: 61_000,
      high: 62_644,
      low: 60_800,
      close: index < 18 ? 61_500 : 59_500,
      volume: 1,
    }));
    const point = computeReversalExitPoint(
      60_000,
      candles,
      true,
      15,
      { barOffset: 0, barCount: 20 },
      'down',
    );
    expect(point?.barIndex).toBeGreaterThanOrEqual(18);
    expect(point?.price).toBe(60_000);
  });

  it('resolves structure cross for H&S style patterns', () => {
    const point = computeReversalExitPoint(
      60_000,
      candles,
      true,
      70,
      { barOffset: 0, barCount: 100 },
      'down',
    );
    expect(point?.barIndex).toBeGreaterThanOrEqual(90);
    expect(point?.price).toBe(60_000);
  });

  it('reversal swing respects structure side for tops and bottoms', () => {
    expect(reversalSwingRespectsStructure(62_650, 62_622, true)).toBe(true);
    expect(reversalSwingRespectsStructure(60_300, 62_622, true)).toBe(false);
    expect(reversalSwingRespectsStructure(58_000, 60_000, false)).toBe(true);
    expect(reversalSwingRespectsStructure(61_000, 60_000, false)).toBe(false);
  });

  it('uses support as zone floor and neckline as exit for double top', () => {
    expect(
      patternZoneFloorPrice({
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
        levels: [
          { label: 'support', price: 60_000 },
          { label: 'resistance', price: 66_436 },
          { label: 'neckline', price: 62_000 },
        ],
      }),
    ).toBe(62_000);
    expect(
      patternExitStructurePrice({
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
        levels: [
          { label: 'support', price: 60_000 },
          { label: 'resistance', price: 66_436 },
          { label: 'neckline', price: 62_000 },
        ],
      }),
    ).toBe(62_000);
  });

  it('resolves resistance as structure level for double top', () => {
    expect(
      patternStructureLevelPrice({
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
        levels: [{ label: 'resistance', price: 62_000 }],
      }),
    ).toBe(62_000);
  });

  it('places pending exit on the last bar when neckline is not yet broken', () => {
    const holding = Array.from({ length: 20 }, (_, index) => ({
      open_time: index * 1_000,
      open: 61_000,
      high: 61_200,
      low: 60_800,
      close: 61_000,
      volume: 1,
    }));
    const point = computeReversalExitPoint(
      60_000,
      holding,
      true,
      10,
      { barOffset: 0, barCount: 20 },
      'down',
    );
    expect(point?.barIndex).toBe(19);
    expect(point?.price).toBe(60_000);
  });
});
