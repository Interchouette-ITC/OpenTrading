// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { DetectedPattern } from '../ai/llm-chat.service';
import {
  CANONICAL_PATTERN_IDS,
  deriveFamilyPrimitives,
  filterDrawableBoundaryTrendlines,
  formatRecoAxisLabel,
  resolveMinReversalSwingBarGap,
  resolvePatternFamily,
  resolveReversalPeakSwings,
  reversalSwingSpanBars,
} from './pattern-family.util';

describe('resolvePatternFamily', () => {
  it('maps every canonical pattern id to a known family', () => {
    for (const id of CANONICAL_PATTERN_IDS) {
      const family = resolvePatternFamily(id);
      expect(family).not.toBe('fallback');
    }
  });

  it('maps head_and_shoulders to hs_family', () => {
    expect(resolvePatternFamily('head_and_shoulders')).toBe('hs_family');
    expect(resolvePatternFamily('inverse_head_and_shoulders')).toBe(
      'hs_family',
    );
  });

  it('maps double_top to horizontal_reversal', () => {
    expect(resolvePatternFamily('double_top')).toBe('horizontal_reversal');
    expect(resolvePatternFamily('triple_bottom')).toBe('horizontal_reversal');
  });

  it('maps ascending_triangle to two_boundary', () => {
    expect(resolvePatternFamily('ascending_triangle')).toBe('two_boundary');
    expect(resolvePatternFamily('bull_flag')).toBe('two_boundary');
  });

  it('keeps sloped channel lines even when average price matches a level', () => {
    const lines = filterDrawableBoundaryTrendlines(
      [
        {
          label: 'upper',
          fromTime: 10,
          fromPrice: 62_500,
          toTime: 80,
          toPrice: 63_500,
        },
        {
          label: 'lower',
          fromTime: 10,
          fromPrice: 61_000,
          toTime: 80,
          toPrice: 62_000,
        },
      ],
      [63_000],
    );
    expect(lines).toHaveLength(2);
  });

  it('maps cup_and_handle to curved', () => {
    expect(resolvePatternFamily('cup_and_handle')).toBe('curved');
  });

  it('maps diamond_top to diamond', () => {
    expect(resolvePatternFamily('diamond_top')).toBe('diamond');
  });

  it('returns fallback for unknown ids', () => {
    expect(resolvePatternFamily('unknown_pattern')).toBe('fallback');
  });
});

describe('formatRecoAxisLabel', () => {
  it('formats target labels with index', () => {
    expect(
      formatRecoAxisLabel('target', { targetIndex: 0, targetCount: 2 }),
    ).toBe('Target 1');
    expect(
      formatRecoAxisLabel('target', { targetIndex: 1, targetCount: 2 }),
    ).toBe('Target 2');
  });

  it('formats invalidation and level labels', () => {
    expect(formatRecoAxisLabel('invalidation')).toBe('Invalidation');
    expect(formatRecoAxisLabel('level', { levelLabel: 'neckline' })).toBe(
      'Neckline',
    );
    expect(formatRecoAxisLabel('level', { levelLabel: 'range_high' })).toBe(
      'Range High',
    );
  });
});

describe('deriveFamilyPrimitives', () => {
  const candles = [
    { open_time: 1_000, open: 98, high: 100, low: 97, close: 99, volume: 1 },
    { open_time: 2_000, open: 99, high: 102, low: 98, close: 101, volume: 1 },
    { open_time: 3_000, open: 101, high: 110, low: 100, close: 108, volume: 1 },
    { open_time: 4_000, open: 108, high: 105, low: 103, close: 104, volume: 1 },
    { open_time: 5_000, open: 104, high: 103, low: 101, close: 102, volume: 1 },
  ];

  it('derives three swing markers for head_and_shoulders from labeled lines', () => {
    const pattern: DetectedPattern = {
      id: 'head_and_shoulders',
      name: 'Head and Shoulders',
      bias: 'bearish',
      levels: [{ label: 'neckline', price: 100 }],
      lines: [
        {
          label: 'left_shoulder',
          fromTime: 1,
          fromPrice: 102,
          toTime: 1,
          toPrice: 102,
        },
        {
          label: 'head',
          fromTime: 2,
          fromPrice: 110,
          toTime: 2,
          toPrice: 110,
        },
        {
          label: 'right_shoulder',
          fromTime: 4,
          fromPrice: 103,
          toTime: 4,
          toPrice: 103,
        },
      ],
    };
    const primitives = deriveFamilyPrimitives(pattern, 'hs_family', candles, {
      barOffset: 0,
      barCount: 5,
    });
    expect(primitives).toHaveLength(3);
    expect(primitives.every((p) => p.kind === 'swing_marker')).toBe(true);
  });

  it('derives reversal swings for double_top geometry', () => {
    const longCandles = Array.from({ length: 20 }, (_, index) => ({
      open_time: index * 1_000,
      open: 98,
      high: index === 8 ? 102 : index === 16 ? 105 : 100,
      low: 97,
      close: 99,
      volume: 1,
    }));
    const pattern: DetectedPattern = {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      start_time: 8,
      end_time: 16,
      levels: [{ label: 'neckline', price: 100 }],
      lines: [
        {
          label: 'left_peak',
          fromTime: 8,
          fromPrice: 102,
          toTime: 8,
          toPrice: 102,
        },
        {
          label: 'right_peak',
          fromTime: 16,
          fromPrice: 105,
          toTime: 16,
          toPrice: 105,
        },
      ],
    };
    const primitives = deriveFamilyPrimitives(
      pattern,
      'horizontal_reversal',
      longCandles,
      { barOffset: 0, barCount: 20 },
    );
    expect(primitives.length).toBeGreaterThanOrEqual(2);
    expect(primitives.every((p) => p.kind === 'reversal_swing')).toBe(true);
    expect(primitives.every((p) => p.barIndex >= 7)).toBe(true);
  });

  it('returns no primitives for two_boundary', () => {
    const pattern: DetectedPattern = {
      id: 'ascending_triangle',
      name: 'Ascending Triangle',
      bias: 'bullish',
      lines: [
        {
          label: 'upper',
          fromTime: 0,
          fromPrice: 110,
          toTime: 4,
          toPrice: 110,
        },
        {
          label: 'lower',
          fromTime: 0,
          fromPrice: 100,
          toTime: 4,
          toPrice: 105,
        },
      ],
    };
    expect(
      deriveFamilyPrimitives(pattern, 'two_boundary', candles, {
        barOffset: 0,
        barCount: 5,
      }),
    ).toEqual([]);
  });

  it('prefers vision peak lines for double-top zone swings', () => {
    const candles = Array.from({ length: 100 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 60_000,
      high: 60_500,
      low: 58_000,
      close: 60_200,
      volume: 1,
    }));
    const pattern: DetectedPattern = {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      start_time: 40,
      end_time: 99,
      levels: [{ label: 'neckline', price: 62_000 }],
      lines: [
        {
          label: 'peak_1',
          fromTime: 52,
          fromPrice: 64_000,
          toTime: 52,
          toPrice: 64_000,
        },
        {
          label: 'peak_2',
          fromTime: 88,
          fromPrice: 64_000,
          toTime: 88,
          toPrice: 64_000,
        },
      ],
    };
    const primitives = resolveReversalPeakSwings(pattern, candles, {
      barOffset: 0,
      barCount: 100,
    });
    expect(primitives).toHaveLength(2);
    expect(primitives[0].barIndex).toBe(52);
    expect(primitives[1].barIndex).toBe(88);
  });

  it('requires wide separation between double-top swings', () => {
    const candles = Array.from({ length: 100 }, (_, index) => {
      const peakA = index === 52;
      const peakB = index === 88;
      const microPeakA = index === 96;
      const microPeakB = index === 98;
      const high =
        peakA || peakB ? 64_000 : microPeakA || microPeakB ? 62_650 : 60_500;
      return {
        open_time: index * 3_600_000,
        open: high - 200,
        high,
        low: 58_000,
        close: high - 100,
        volume: 1,
      };
    });
    const pattern: DetectedPattern = {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      start_time: 40,
      end_time: 99,
      levels: [
        { label: 'support', price: 60_000 },
        { label: 'resistance', price: 62_000 },
      ],
      lines: [
        {
          label: 'peak_1',
          fromTime: 52,
          fromPrice: 64_000,
          toTime: 52,
          toPrice: 64_000,
        },
        {
          label: 'peak_2',
          fromTime: 88,
          fromPrice: 64_000,
          toTime: 88,
          toPrice: 64_000,
        },
      ],
    };
    const primitives = deriveFamilyPrimitives(
      pattern,
      'horizontal_reversal',
      candles,
      { barOffset: 0, barCount: 100 },
    );
    expect(primitives.length).toBe(2);
    expect(reversalSwingSpanBars(primitives)).toBeGreaterThanOrEqual(
      resolveMinReversalSwingBarGap(40, 99),
    );
    expect(primitives[0].barIndex).toBeLessThanOrEqual(55);
    expect(primitives[1].barIndex).toBeGreaterThanOrEqual(85);
  });

  it('rejects vision peaks below the zone floor for double top', () => {
    const candles = Array.from({ length: 100 }, (_, index) => {
      const rallyLow = index === 58;
      const recentHighA = index === 72;
      const recentHighB = index === 88;
      const high = rallyLow
        ? 60_300
        : recentHighA || recentHighB
          ? 62_650
          : 61_000;
      return {
        open_time: index * 3_600_000,
        open: high - 200,
        high,
        low: high - 800,
        close: high - 100,
        volume: 1,
      };
    });
    const pattern: DetectedPattern = {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      start_time: 55,
      end_time: 99,
      levels: [{ label: 'neckline', price: 62_622 }],
      lines: [
        {
          label: 'peak_1',
          fromTime: 58,
          fromPrice: 60_300,
          toTime: 58,
          toPrice: 60_300,
        },
        {
          label: 'peak_2',
          fromTime: 98,
          fromPrice: 62_650,
          toTime: 98,
          toPrice: 62_650,
        },
      ],
    };
    const primitives = deriveFamilyPrimitives(
      pattern,
      'horizontal_reversal',
      candles,
      { barOffset: 0, barCount: 100 },
    );
    expect(primitives.length).toBe(2);
    expect(primitives.every((p) => p.price >= 62_000)).toBe(true);
    expect(primitives[0].barIndex).toBe(72);
    expect(primitives[1].barIndex).toBe(88);
  });

  it('prefers candle pivots when labeled peaks cluster at the chart tail', () => {
    const candles = Array.from({ length: 100 }, (_, index) => {
      const isJunePeak = index === 22 || index === 58;
      const isJulyRally = index >= 92;
      const high = isJunePeak ? 66_000 : isJulyRally ? 62_200 : 60_000;
      return {
        open_time: index * 3_600_000,
        open: high - 200,
        high,
        low: high - 800,
        close: high - 100,
        volume: 1,
      };
    });
    const pattern: DetectedPattern = {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      start_time: 90,
      end_time: 99,
      levels: [{ label: 'neckline', price: 61_000 }],
      lines: [
        {
          label: 'peak_1',
          fromTime: 95,
          fromPrice: 62_200,
          toTime: 95,
          toPrice: 62_200,
        },
        {
          label: 'peak_2',
          fromTime: 98,
          fromPrice: 62_200,
          toTime: 98,
          toPrice: 62_200,
        },
      ],
    };
    const primitives = deriveFamilyPrimitives(
      pattern,
      'horizontal_reversal',
      candles,
      { barOffset: 0, barCount: 100 },
    );
    expect(primitives.length).toBeGreaterThanOrEqual(2);
    expect(primitives[0].barIndex).toBeGreaterThanOrEqual(39);
    expect(primitives[primitives.length - 1].barIndex).toBeGreaterThanOrEqual(
      58,
    );
  });

  it('ignores June peaks outside the action window for double_top', () => {
    const juneCandles = Array.from({ length: 100 }, (_, index) => {
      const junePeak = index === 8;
      const recentPeakA = index === 72;
      const recentPeakB = index === 88;
      const high = junePeak
        ? 66_500
        : recentPeakA || recentPeakB
          ? 62_400
          : 60_000;
      return {
        open_time: index * 3_600_000,
        open: high - 200,
        high,
        low: high - 800,
        close: high - 100,
        volume: 1,
      };
    });
    const junePattern: DetectedPattern = {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      start_time: 0,
      end_time: 99,
      levels: [{ label: 'neckline', price: 61_000 }],
      lines: [
        {
          label: 'peak_1',
          fromTime: 8,
          fromPrice: 66_500,
          toTime: 8,
          toPrice: 66_500,
        },
        {
          label: 'peak_2',
          fromTime: 88,
          fromPrice: 62_400,
          toTime: 88,
          toPrice: 62_400,
        },
      ],
    };
    const junePrimitives = deriveFamilyPrimitives(
      junePattern,
      'horizontal_reversal',
      juneCandles,
      { barOffset: 0, barCount: 100 },
    );
    expect(junePrimitives.length).toBeGreaterThanOrEqual(2);
    expect(junePrimitives[0].barIndex).toBeGreaterThanOrEqual(39);
    expect(junePrimitives[0].barIndex).not.toBe(8);
    expect(
      junePrimitives[junePrimitives.length - 1].barIndex,
    ).toBeGreaterThanOrEqual(72);
  });
});
