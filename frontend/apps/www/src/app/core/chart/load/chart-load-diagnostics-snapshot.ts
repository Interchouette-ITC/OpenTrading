// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi } from 'lightweight-charts';
import type { LogicalRange } from '../sync/chart-logical-range.util';

export interface ChartViewportSnapshot {
  paneId: string;
  candleCount: number;
  seriesLength: number | null;
  priceScaleWidth: number | null;
  logicalRange: LogicalRange | null;
  timeRange: { from: unknown; to: unknown } | null;
  yScale: { from: number; to: number; span: number } | null;
  /** Min/max of series values in the visible time window (null if unavailable). */
  visibleDataY: { min: number; max: number } | null;
}

type PriceScaleReadable = {
  priceScale(): {
    width?: () => number;
    getVisibleRange(): { from: number; to: number } | null;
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

function timeToSec(time: unknown): number | null {
  if (typeof time === 'number' && Number.isFinite(time)) {
    return time;
  }
  if (
    time &&
    typeof time === 'object' &&
    'timestamp' in time &&
    typeof (time as { timestamp: unknown }).timestamp === 'number'
  ) {
    return (time as { timestamp: number }).timestamp;
  }
  return null;
}

function pointYMinMax(point: {
  value?: number;
  open?: number;
  high?: number;
  low?: number;
  close?: number;
}): { min: number; max: number } | null {
  if (typeof point.value === 'number' && Number.isFinite(point.value)) {
    return { min: point.value, max: point.value };
  }
  const highs = [point.high, point.open, point.close, point.low].filter(
    (v): v is number => typeof v === 'number' && Number.isFinite(v),
  );
  if (highs.length === 0) {
    return null;
  }
  return { min: Math.min(...highs), max: Math.max(...highs) };
}

/** Min/max of series points whose time falls in [fromSec, toSec]. */
export function visibleSeriesDataY(
  series: PriceScaleReadable | null,
  fromSec: number,
  toSec: number,
): { min: number; max: number } | null {
  if (!series || typeof series.data !== 'function') {
    return null;
  }
  let data: ReturnType<NonNullable<PriceScaleReadable['data']>>;
  try {
    data = series.data();
  } catch {
    return null;
  }
  if (!Array.isArray(data) || data.length === 0) {
    return null;
  }
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const point of data) {
    const t = timeToSec(point.time);
    if (t === null || t < fromSec || t > toSec) {
      continue;
    }
    const ym = pointYMinMax(point);
    if (!ym) {
      continue;
    }
    min = Math.min(min, ym.min);
    max = Math.max(max, ym.max);
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) {
    return null;
  }
  return { min, max };
}

/** Captures logical/time viewport for chart-load debug logs. */
export function snapshotChartViewport(
  paneId: string,
  chart: IChartApi | null,
  candleCount: number,
  seriesLength: number | null = null,
  priceScaleWidth: number | null = null,
  mainSeries: PriceScaleReadable | null = null,
): ChartViewportSnapshot {
  const timeScale = chart?.timeScale() ?? null;
  const logicalRange = timeScale?.getVisibleLogicalRange() ?? null;
  let timeRange: { from: unknown; to: unknown } | null = null;
  if (timeScale) {
    try {
      timeRange = timeScale.getVisibleRange() ?? null;
    } catch {
      timeRange = null;
    }
  }

  let yScale: { from: number; to: number; span: number } | null = null;
  if (mainSeries) {
    try {
      const range = mainSeries.priceScale().getVisibleRange();
      if (range) {
        yScale = {
          from: range.from,
          to: range.to,
          span: range.to - range.from,
        };
      }
    } catch {
      yScale = null;
    }
  }

  let visibleDataY: { min: number; max: number } | null = null;
  if (mainSeries && timeRange) {
    const fromSec = timeToSec(timeRange.from);
    const toSec = timeToSec(timeRange.to);
    if (fromSec !== null && toSec !== null) {
      visibleDataY = visibleSeriesDataY(mainSeries, fromSec, toSec);
    }
  }

  return {
    paneId,
    candleCount,
    seriesLength,
    priceScaleWidth,
    logicalRange,
    timeRange,
    yScale,
    visibleDataY,
  };
}
