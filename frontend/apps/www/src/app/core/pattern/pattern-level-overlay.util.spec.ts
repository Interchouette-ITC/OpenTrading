// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  collectPatternReferencePrices,
  collectRichLevelDraws,
  patternPriceMatchesReference,
} from './pattern-level-overlay.util';

describe('pattern-level-overlay', () => {
  it('drops support and resistance levels for bear flag with channel lines', () => {
    const draws = collectRichLevelDraws({
      id: 'bear_flag',
      name: 'Bear Flag',
      bias: 'bearish',
      targets: [60_000],
      invalidation: 64_000,
      levels: [
        { label: 'support', price: 62_000 },
        { label: 'resistance', price: 63_500 },
      ],
      lines: [
        {
          label: 'upper',
          fromTime: 40,
          fromPrice: 63_500,
          toTime: 70,
          toPrice: 63_200,
        },
        {
          label: 'lower',
          fromTime: 40,
          fromPrice: 62_500,
          toTime: 70,
          toPrice: 62_100,
        },
      ],
    });
    expect(draws.map((d) => d.label)).toEqual(
      expect.arrayContaining(['Target', 'Invalidation']),
    );
    expect(draws.map((d) => d.label)).not.toEqual(
      expect.arrayContaining(['Support', 'Resistance']),
    );
  });

  it('collects targets, invalidation, and support/resistance levels', () => {
    const draws = collectRichLevelDraws({
      id: 'descending_triangle',
      name: 'Descending Triangle',
      bias: 'bearish',
      targets: [62_000, 64_000],
      invalidation: 58_000,
      levels: [
        { label: 'support', price: 59_000 },
        { label: 'neckline', price: 60_500 },
      ],
    });
    expect(draws.map((d) => d.label)).toEqual(
      expect.arrayContaining([
        'Target 1',
        'Target 2',
        'Invalidation',
        'Support',
        'Neckline',
      ]),
    );
  });

  it('patternPriceMatchesReference uses relative tolerance', () => {
    expect(patternPriceMatchesReference(60_030, [60_000])).toBe(true);
    expect(patternPriceMatchesReference(59_000, [60_000])).toBe(false);
  });

  it('collects horizontal levels from pattern.lines when levels array is empty', () => {
    const draws = collectRichLevelDraws({
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      targets: [55_000],
      invalidation: 63_000,
      lines: [
        {
          label: 'neckline',
          fromTime: 15,
          fromPrice: 60_000,
          toTime: 75,
          toPrice: 60_000,
        },
      ],
    });
    expect(draws.map((d) => d.label)).toEqual(
      expect.arrayContaining(['Target', 'Invalidation', 'Neckline']),
    );
  });

  it('collectPatternReferencePrices includes line endpoints', () => {
    const prices = collectPatternReferencePrices({
      id: 'x',
      name: 'X',
      bias: 'neutral',
      targets: [100],
      lines: [
        {
          label: 'upper',
          fromTime: 1,
          fromPrice: 110,
          toTime: 2,
          toPrice: 108,
        },
      ],
    });
    expect(prices).toEqual(expect.arrayContaining([100, 110, 108]));
  });
});
