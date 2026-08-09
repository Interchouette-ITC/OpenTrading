// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { InjectionToken } from '@angular/core';
import type { IChartApi } from 'lightweight-charts';
import type { ChartPriceScaleKey } from '../scale/chart-price-scale-persistence.service';
import type { OhlcCandle } from '../load/chart.service';

/** Main series shape used for scale adapter and sync registration. */
export type IndicatorMainSeries = {
  priceScale(): {
    width(): number;
    getVisibleRange(): { from: number; to: number } | null;
    setVisibleRange(range: { from: number; to: number }): void;
  };
  data?: () => ReadonlyArray<{
    time?: unknown;
    value?: number;
    open?: number;
    high?: number;
    low?: number;
    close?: number;
  }>;
};

/** Per-indicator recipe consumed by IndicatorPaneController. */
export interface IndicatorPaneRecipe<TRefs, TPoint> {
  pane: string;
  chartKey: ChartPriceScaleKey;
  usesInterval?: boolean;
  /** When set, chart create clamps width/height to at least this size. */
  minContainerSize?: number;
  /** When true, identical OHLC fingerprint skips apply. */
  skipIdenticalFingerprint?: boolean;
  createSeries: (chart: IChartApi, interval: string) => TRefs;
  afterCreateSeries?: (refs: TRefs) => void;
  getMainSeries: (refs: TRefs) => IndicatorMainSeries | null;
  /** When provided, register series length + main series with time-scale sync. */
  getSeriesLength?: (refs: TRefs) => number | null;
  setFullData: (
    refs: TRefs,
    candles: OhlcCandle[],
    interval: string,
  ) => TPoint[];
  tryIncremental?: (
    refs: TRefs,
    candles: OhlcCandle[],
    prevCandles: OhlcCandle[],
    prevLastData: TPoint[],
    interval: string,
  ) => TPoint[] | null;
  afterFirstFullApply?: (refs: TRefs) => void;
  getFullMinMax: (
    lastData: TPoint[],
    candles: OhlcCandle[],
  ) => { min: number; max: number };
  getMinMaxInRange: (
    lastData: TPoint[],
    candles: OhlcCandle[],
    fromSec: number,
    toSec: number,
  ) => { min: number; max: number };
  hasScaleData: (lastData: TPoint[], candles: OhlcCandle[]) => boolean;
}

export const INDICATOR_PANE_RECIPE = new InjectionToken<
  IndicatorPaneRecipe<unknown, unknown>
>('INDICATOR_PANE_RECIPE');
