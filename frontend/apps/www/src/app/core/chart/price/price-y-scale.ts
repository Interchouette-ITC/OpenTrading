// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { ISeriesApi } from 'lightweight-charts';
import type { OhlcCandle } from '../load/chart.service';
import type { ChartScaleAdapter } from '../scale/chart-scale-actions.service';
import type { ChartScaleActionsService } from '../scale/chart-scale-actions.service';
import type { PriceCandleMode } from '../../types/center-chart.types';
import {
  getPriceChartMinMaxInRange,
  timeRangeToCandleIndices,
} from '../scale/chart-scale-range.util';
import type { PriceChartInputs } from './price-chart.types';

export type PendingInitialYScale = {
  adapter: ChartScaleAdapter;
  markApplied: () => void;
};

/** True when interval or candle mode changed without destroying the LWC pane. */
export function seriesBindClearsStickyAutoFit(
  prev: { interval: string; mode: PriceCandleMode },
  next: { interval: string; mode: PriceCandleMode },
): boolean {
  return prev.interval !== next.interval || prev.mode !== next.mode;
}

/** Computes series min max. */
export function computeSeriesMinMax(
  candles: OhlcCandle[],
  mode: PriceCandleMode,
): { min: number; max: number } {
  if (candles.length === 0) {
    return { min: 0, max: 0 };
  }
  return getPriceChartMinMaxInRange(candles, 0, candles.length - 1, mode);
}

/** Computes data min max from candles. */
export function computeDataMinMaxFromCandles(
  candles: OhlcCandle[],
  mode: PriceCandleMode,
  quotes: Array<number | null | undefined>,
): { min: number; max: number } {
  if (candles.length === 0) return { min: 0, max: 0 };
  const { min, max } = computeSeriesMinMax(candles, mode);
  let dataMin = min;
  let dataMax = max;
  for (const p of quotes) {
    if (p != null && Number.isFinite(p)) {
      dataMin = Math.min(dataMin, p);
      dataMax = Math.max(dataMax, p);
    }
  }
  return { min: dataMin, max: dataMax };
}

/** Computes data min max in time range. */
export function computeDataMinMaxInTimeRange(
  candles: OhlcCandle[],
  mode: PriceCandleMode,
  fromSec: number,
  toSec: number,
): { min: number; max: number } {
  const indices = timeRangeToCandleIndices(candles, fromSec, toSec);
  if (!indices) return { min: 0, max: 0 };
  return getPriceChartMinMaxInRange(candles, indices.iFrom, indices.iTo, mode);
}

/** Sets price visible range. */
export function setPriceVisibleRange(
  getSeries: () => ISeriesApi<'Candlestick'> | null,
  from: number,
  to: number,
): void {
  const series = getSeries();
  if (!series) return;
  try {
    series.priceScale().applyOptions({ autoScale: false });
    series.priceScale().setVisibleRange({ from, to });
  } catch {
    requestAnimationFrame(() => {
      try {
        const s = getSeries();
        s?.priceScale().applyOptions({ autoScale: false });
        s?.priceScale().setVisibleRange({ from, to });
      } catch {
        // Ignore if scale not ready.
      }
    });
  }
}

/** Commit price yscale on load. */
export function commitPriceYScaleOnLoad(args: {
  inputs: PriceChartInputs;
  dataMin: number;
  dataMax: number;
  autoFitApplied: boolean;
  getAdapter: () => ChartScaleAdapter;
  chartScaleActions: ChartScaleActionsService;
  markAutoFitApplied: () => void;
  setPending: (pending: PendingInitialYScale | null) => void;
}): void {
  const adapter = args.getAdapter();
  if (args.inputs.autoFitOnInit) {
    if (args.autoFitApplied) {
      return;
    }
    const result = args.chartScaleActions.applyInitialYScale(adapter, {
      autoFitOnInit: true,
      dataMin: args.dataMin,
      dataMax: args.dataMax,
    });
    if (result.usedAuto) {
      args.markAutoFitApplied();
      args.setPending(null);
    } else {
      args.setPending({
        adapter,
        markApplied: args.markAutoFitApplied,
      });
    }
    return;
  }
  args.chartScaleActions.applyInitialYScale(adapter, {
    autoFitOnInit: false,
    dataMin: args.dataMin,
    dataMax: args.dataMax,
  });
}

/** Retry pending initial yscale. */
export function retryPendingInitialYScale(
  pending: PendingInitialYScale | null,
  chartScaleActions: ChartScaleActionsService,
  clearPending: () => void,
): void {
  if (!pending) {
    return;
  }
  if (chartScaleActions.applyAutoIfReady(pending.adapter)) {
    pending.markApplied();
    clearPending();
  }
}
