// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { UTCTimestamp } from 'lightweight-charts';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import type { OhlcCandle } from '../chart/load/chart.service';
import {
  resolvePatternChartTime,
  type PatternBarViewport,
  type PatternTimeSpan,
} from './pattern-chart-time.util';

export interface PatternTrendlineChartOptions {
  patternSpan?: PatternTimeSpan;
  viewport?: PatternBarViewport;
}

/** True when a pattern line is a swing/peak marker, not an LWC line segment. */
export function isPointMarkerTrendline(
  line: Pick<
    PatternTrendlineOverlay,
    'fromTime' | 'toTime' | 'fromPrice' | 'toPrice'
  >,
): boolean {
  return line.fromTime === line.toTime;
}

/** Builds strictly ascending chart points for one trendline, or null when degenerate. */
export function buildPatternTrendlineSeriesData(
  trendline: PatternTrendlineOverlay,
  candles: OhlcCandle[],
  options?: PatternTrendlineChartOptions,
): Array<{ time: UTCTimestamp; value: number }> | null {
  if (isPointMarkerTrendline(trendline)) {
    return null;
  }
  const fromTime = resolvePatternChartTime(
    trendline.fromTime,
    candles,
    options?.patternSpan,
    options?.viewport,
  );
  const toTime = resolvePatternChartTime(
    trendline.toTime,
    candles,
    options?.patternSpan,
    options?.viewport,
  );
  if (fromTime == null || toTime == null) {
    return null;
  }
  if (fromTime === toTime) {
    return null;
  }
  if (fromTime < toTime) {
    return [
      { time: fromTime, value: trendline.fromPrice },
      { time: toTime, value: trendline.toPrice },
    ];
  }
  return [
    { time: toTime, value: trendline.toPrice },
    { time: fromTime, value: trendline.fromPrice },
  ];
}
