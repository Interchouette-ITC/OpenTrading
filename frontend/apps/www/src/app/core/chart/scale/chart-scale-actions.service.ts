// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import type { IChartApi } from 'lightweight-charts';
import { CHART_Y_AXIS_ZONE_PX } from '../../constants/chart.constants';
import {
  ChartPriceScalePersistenceService,
  type ChartPriceScaleKey,
} from './chart-price-scale-persistence.service';
import type { OhlcCandle } from '../load/chart.service';
import type { ExportableChartType } from '../../types/center-chart.types';
import {
  getMinMaxInRangeForExport,
  timeRangeToCandleIndices,
  type ExportChartScaleType,
} from './chart-scale-range.util';
import type { MainSeriesLike } from '../recipes/types';

/** Adapter for Auto/Reset scale actions; each chart type implements this. */
export interface ChartScaleAdapter {
  getChart(): IChartApi | null;
  getMainSeries(): {
    priceScale(): {
      getVisibleRange(): { from: number; to: number } | null;
      setVisibleRange(range: { from: number; to: number }): void;
    };
  } | null;
  getChartKey(): ChartPriceScaleKey;
  getSymbol(): string;
  getExchangeId(): number;
  getInterval?(): string | undefined;
  getFullDataMinMax(): { min: number; max: number };
  getDataMinMaxInTimeRange(
    fromSec: number,
    toSec: number,
  ): { min: number; max: number };
  setVisibleRange(from: number, to: number): void;
}

/** Converts time-scale bound (UTCTimestamp number or BusinessDay) to seconds. */
export function timeRangeBoundToSeconds(t: unknown): number {
  if (typeof t === 'number') return t;
  const b = t as { year: number; month: number; day: number };
  return new Date(b.year, b.month - 1, b.day).getTime() / 1000;
}

/** Parameters to build a ChartScaleAdapter; setVisibleRange is optional and defaults to try + requestAnimationFrame fallback. */
export interface ChartScaleAdapterParams extends Omit<
  ChartScaleAdapter,
  'setVisibleRange'
> {
  setVisibleRange?: (from: number, to: number) => void;
}

/** Builds a ChartScaleAdapter from getters and optional setVisibleRange. Uses default setVisibleRange (try + requestAnimationFrame) when omitted. */
export function createChartScaleAdapter(
  params: ChartScaleAdapterParams,
): ChartScaleAdapter {
  const setVisibleRange: (from: number, to: number) => void =
    params.setVisibleRange ??
    ((from, to) => {
      const series = params.getMainSeries();
      if (series) {
        try {
          series.priceScale().setVisibleRange({ from, to });
        } catch {
          requestAnimationFrame(() => {
            params.getMainSeries()?.priceScale().setVisibleRange({ from, to });
          });
        }
      }
    });
  return { ...params, setVisibleRange };
}

/**
 * Builds a ChartScaleAdapter for a hidden export chart when the chart type has scale min/max support.
 * Same Auto logic for all supported types; returns null for types that use library auto-scale (e.g. MACD).
 */
export function createExportChartScaleAdapter(
  chart: IChartApi,
  mainSeries: MainSeriesLike,
  chartType: ExportableChartType,
  candles: OhlcCandle[],
  symbol: string,
  exchangeId: number,
  intervalApi: string,
): ChartScaleAdapter | null {
  const supported: ExportChartScaleType[] = [
    'price',
    'priceMa',
    'volume',
    'rsi',
    'mfi',
  ];
  if (!supported.includes(chartType as ExportChartScaleType)) {
    return null;
  }
  const scaleType = chartType as ExportChartScaleType;
  const n = candles.length;
  const chartKey: ChartPriceScaleKey =
    scaleType === 'volume'
      ? 'volume'
      : scaleType === 'rsi'
        ? 'rsi'
        : scaleType === 'mfi'
          ? 'mfi'
          : 'price';
  const getFullDataMinMax = (): { min: number; max: number } =>
    n === 0
      ? { min: 0, max: 0 }
      : getMinMaxInRangeForExport(scaleType, candles, 0, n - 1);
  const getDataMinMaxInTimeRange = (
    fromSec: number,
    toSec: number,
  ): { min: number; max: number } => {
    const indices = timeRangeToCandleIndices(candles, fromSec, toSec);
    if (!indices) return { min: 0, max: 0 };
    return getMinMaxInRangeForExport(
      scaleType,
      candles,
      indices.iFrom,
      indices.iTo,
    );
  };
  return createChartScaleAdapter({
    getChart: () => chart,
    getMainSeries: () =>
      mainSeries as NonNullable<ReturnType<ChartScaleAdapter['getMainSeries']>>,
    getChartKey: () => chartKey,
    getSymbol: () => symbol,
    getExchangeId: () => exchangeId,
    getInterval: () => intervalApi,
    getFullDataMinMax,
    getDataMinMaxInTimeRange,
    setVisibleRange: (from, to) => {
      mainSeries.priceScale().setVisibleRange({ from, to });
    },
  });
}

/** Price-scale context menu, persistence, and auto or saved range actions. */
@Injectable({ providedIn: 'root' })
export class ChartScaleActionsService {
  private readonly persistence = inject(ChartPriceScalePersistenceService);

  /** Returns client position for the context menu if the event is in the Y-axis zone; otherwise null. */
  getContextMenuPosition(
    event: MouseEvent,
    container: HTMLElement,
  ): { x: number; y: number } | null {
    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    if (x < rect.width - CHART_Y_AXIS_ZONE_PX) return null;
    return { x: event.clientX, y: event.clientY };
  }

  /** Applies saved range (or full range if none saved) for initial load. */
  applySavedRange(
    adapter: ChartScaleAdapter,
    dataMin: number,
    dataMax: number,
  ): void {
    const series = adapter.getMainSeries();
    if (!series) return;
    const saved = this.persistence.getSavedRange(
      adapter.getChartKey(),
      adapter.getSymbol(),
      adapter.getExchangeId(),
      adapter.getInterval?.(),
    );
    const range = saved ?? { from: dataMin, to: dataMax };
    try {
      series.priceScale().setVisibleRange(range);
    } catch {
      requestAnimationFrame(() => {
        try {
          adapter.getMainSeries()?.priceScale().setVisibleRange(range);
        } catch {
          // Ignore if scale not ready.
        }
      });
    }
  }

  /** Auto: fit Y scale to currently visible data. */
  applyAuto(adapter: ChartScaleAdapter): void {
    this.applyAutoIfReady(adapter);
  }

  /** Auto-fit when the time axis has a visible range; returns whether scale was applied. */
  applyAutoIfReady(adapter: ChartScaleAdapter): boolean {
    const chart = adapter.getChart();
    const series = adapter.getMainSeries();
    if (!chart || !series) {
      return false;
    }
    const timeRange = chart.timeScale().getVisibleRange();
    if (!timeRange) {
      return false;
    }
    const fromSec = timeRangeBoundToSeconds(timeRange.from);
    const toSec = timeRangeBoundToSeconds(timeRange.to);
    let { min, max } = adapter.getDataMinMaxInTimeRange(fromSec, toSec);
    if (min === max) {
      const full = adapter.getFullDataMinMax();
      if (full.max > full.min) {
        min = full.min;
        max = full.max;
      } else {
        return false;
      }
    }
    adapter.setVisibleRange(min, max);
    return true;
  }

  /** Applies Y-scale on initial load: auto-fit when requested, else saved or full data range. */
  applyInitialYScale(
    adapter: ChartScaleAdapter,
    opts: {
      autoFitOnInit: boolean;
      dataMin: number;
      dataMax: number;
    },
  ): { applied: boolean; usedAuto: boolean } {
    if (!opts.autoFitOnInit) {
      this.applySavedRange(adapter, opts.dataMin, opts.dataMax);
      return { applied: true, usedAuto: false };
    }
    if (this.applyAutoIfReady(adapter)) {
      return { applied: true, usedAuto: true };
    }
    // Policy path: never restore persisted Y (cross-TF contamination).
    // Temporary full-range placeholder until pending retry can auto-fit.
    adapter.setVisibleRange(opts.dataMin, opts.dataMax);
    return { applied: true, usedAuto: false };
  }

  /** Reset: clear saved range and set Y scale to full data range. */
  applyReset(adapter: ChartScaleAdapter): void {
    const series = adapter.getMainSeries();
    if (!series) return;
    this.persistence.clearSavedRange(
      adapter.getChartKey(),
      adapter.getSymbol(),
      adapter.getExchangeId(),
      adapter.getInterval?.(),
    );
    const { min, max } = adapter.getFullDataMinMax();
    adapter.setVisibleRange(min, max);
  }
}
