// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../load/chart.service';
import type { ChartViewport } from '../../types/chart-viewport.types';
import type { ChartTimeScaleSyncService } from './chart-time-scale-sync.service';
import type { LogicalRange } from './chart-time-scale-sync.service';
import { priceChartSyncId } from './chart-sync-id.util';

/** Builds viewport metadata from candles and the visible logical range. */
export function chartViewportFromCandles(
  candles: OhlcCandle[],
  logicalRange: LogicalRange | null,
): ChartViewport | null {
  if (!logicalRange || candles.length === 0) {
    return null;
  }
  const from = Math.max(0, Math.floor(logicalRange.from));
  const logicalTo = Math.ceil(logicalRange.to);
  const barCount = Math.max(1, logicalTo - from);
  const candleEnd = Math.min(candles.length, logicalTo);
  if (candleEnd <= from) {
    return null;
  }
  let priceLow = Number.POSITIVE_INFINITY;
  let priceHigh = Number.NEGATIVE_INFINITY;
  for (let index = from; index < candleEnd; index += 1) {
    const candle = candles[index];
    priceLow = Math.min(priceLow, candle.low);
    priceHigh = Math.max(priceHigh, candle.high);
  }
  const lastCandleIndex = Math.max(
    0,
    Math.min(barCount - 1, candles.length - 1 - from),
  );
  return {
    bar_offset: from,
    bar_count: barCount,
    last_candle_index: lastCandleIndex,
    price_low: Number.isFinite(priceLow) ? priceLow : undefined,
    price_high: Number.isFinite(priceHigh) ? priceHigh : undefined,
  };
}

/** Builds viewport metadata from the pattern-reco price pane, with sync fallback. */
export function resolvePatternRecoChartViewport(
  patternRecoSectionId: string | null,
  candles: OhlcCandle[],
  timeScaleSync: ChartTimeScaleSyncService,
): ChartViewport | null {
  if (candles.length === 0) {
    return null;
  }
  const range =
    (patternRecoSectionId != null
      ? timeScaleSync.getLogicalRangeForSyncId(
          priceChartSyncId(patternRecoSectionId),
        )
      : null) ?? timeScaleSync.getReferenceCandleLogicalRange();
  return chartViewportFromCandles(candles, range);
}
