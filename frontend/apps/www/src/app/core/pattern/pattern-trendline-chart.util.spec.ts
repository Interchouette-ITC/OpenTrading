// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  buildPatternTrendlineSeriesData,
  isPointMarkerTrendline,
} from './pattern-trendline-chart.util';

const candles = Array.from({ length: 100 }, (_, index) => ({
  open_time: 1_782_820_800_000 + index * 3_600_000,
  open: 60_000,
  high: 61_000,
  low: 59_000,
  close: 60_500,
  volume: 1,
}));

describe('pattern-trendline-chart.util', () => {
  it('treats equal from/to time as point markers', () => {
    expect(
      isPointMarkerTrendline({
        fromTime: 20,
        toTime: 20,
        fromPrice: 64_000,
        toPrice: 64_000,
      }),
    ).toBe(true);
  });

  it('returns null series data for peak point lines', () => {
    const data = buildPatternTrendlineSeriesData(
      {
        fromTime: 20,
        toTime: 20,
        fromPrice: 64_000,
        toPrice: 64_000,
        label: 'peak_1',
      },
      candles,
      { viewport: { barOffset: 0, barCount: 100 } },
    );
    expect(data).toBeNull();
  });

  it('returns ascending points for neckline segments', () => {
    const data = buildPatternTrendlineSeriesData(
      {
        fromTime: 15,
        toTime: 75,
        fromPrice: 60_000,
        toPrice: 60_000,
        label: 'neckline',
      },
      candles,
      { viewport: { barOffset: 0, barCount: 100 } },
    );
    expect(data).not.toBeNull();
    if (data) {
      expect(data).toHaveLength(2);
      expect(data[0].time).toBeLessThan(data[1].time);
    }
  });
});
