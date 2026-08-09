// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * @vitest-environment jsdom
 */

import { describe, expect, it } from 'vitest';
import { visibleSeriesDataY } from './chart-load-diagnostics-snapshot';

describe('visibleSeriesDataY', () => {
  it('returns min/max of value points inside the time window', () => {
    const series = {
      priceScale: () => ({ getVisibleRange: () => null }),
      data: () => [
        { time: 100, value: 1 },
        { time: 200, value: 5 },
        { time: 300, value: 3 },
        { time: 400, value: 99 },
      ],
    };
    expect(visibleSeriesDataY(series, 150, 350)).toEqual({ min: 3, max: 5 });
  });

  it('uses OHLC high/low when value is absent', () => {
    const series = {
      priceScale: () => ({ getVisibleRange: () => null }),
      data: () => [
        { time: 10, open: 1, high: 4, low: 0.5, close: 2 },
        { time: 20, open: 2, high: 3, low: 1, close: 2.5 },
      ],
    };
    expect(visibleSeriesDataY(series, 10, 20)).toEqual({ min: 0.5, max: 4 });
  });
});
