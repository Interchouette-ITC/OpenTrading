// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  LineSeries,
  type IPriceLine,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { OhlcCandle } from '../load/chart.service';
import type {
  PatternTrendlineOverlay,
  PriceOverlay,
} from '../../pattern/pattern-recognition.service';
import type { FamilyPrimitive } from '../../pattern/pattern-family.util';
import { buildPatternTrendlineSeriesData } from '../../pattern/pattern-trendline-chart.util';
import type { PlanEntryZone } from '../../pattern/trading-plan-price.util';
import { PlanEntryZonePrimitive } from '../../pattern/plan-entry-zone-primitive';
import { openTimeMsToUtcTimestamp } from '../sync/chart-time.util';
import type { PatternTrendlinePaintOptions } from './price-chart.types';
import {
  patternOverlayStyle,
  patternShapeColorForBias,
  patternTrendlineLineStyle,
} from './price-overlay-style';

export type PricePatternPaintDeps = {
  getChart: () => IChartApi | null;
  getMainSeries: () => ISeriesApi<'Candlestick'> | null;
  axisLabelTextColor: () => string;
};

/** Pattern price lines, trendlines, markers, and plan entry zone. */
export class PricePatternPaint {
  private patternLines: IPriceLine[] = [];
  private patternLineByKey = new Map<string, IPriceLine>();
  private patternLineSeries: ISeriesApi<'Candlestick'> | null = null;
  private patternTrendlineByKey = new Map<string, ISeriesApi<'Line'>>();
  private patternMarkerByKey = new Map<string, ISeriesApi<'Line'>>();
  private patternExitPointSeries: ISeriesApi<'Line'> | null = null;
  private patternExitPointKey: string | null = null;
  private planEntryZonePrimitive: PlanEntryZonePrimitive | null = null;
  private patternShapeChart: IChartApi | null = null;

  /** Constructs the instance. */
  constructor(private readonly deps: PricePatternPaintDeps) {}

  /** Whether has painted. */
  hasPainted(): boolean {
    return (
      this.patternLines.length > 0 ||
      this.patternTrendlineByKey.size > 0 ||
      this.patternExitPointSeries != null ||
      this.patternMarkerByKey.size > 0
    );
  }

  /** Returns pattern shape chart. */
  getPatternShapeChart(): IChartApi | null {
    return this.patternShapeChart;
  }

  /** Removes pattern price lines and trendline/marker series; leaves candlesticks intact. */
  clearOverlays(): void {
    const series = this.deps.getMainSeries();
    if (series && this.patternLines.length > 0) {
      for (const line of this.patternLines) {
        series.removePriceLine(line);
      }
    }
    this.patternLines = [];
    this.patternLineByKey.clear();
    this.patternLineSeries = null;
    this.clearPatternTrendlines();
    this.clearPlanEntryZone();
  }

  /** Clears series refs without removeSeries (chart already torn down). */
  discardOnDestroy(mainSeries: ISeriesApi<'Candlestick'> | null): void {
    if (mainSeries && this.patternLines.length > 0) {
      for (const line of this.patternLines) {
        mainSeries.removePriceLine(line);
      }
    }
    this.patternLines = [];
    this.patternLineByKey.clear();
    this.patternLineSeries = null;
    this.patternTrendlineByKey.clear();
    this.patternMarkerByKey.clear();
    this.patternExitPointSeries = null;
    this.patternExitPointKey = null;
    this.patternShapeChart = null;
    this.planEntryZonePrimitive = null;
  }

  /** Applies plan entry zone. */
  applyPlanEntryZone(zone: PlanEntryZone | null): void {
    const series = this.deps.getMainSeries();
    if (!series || !zone) {
      this.clearPlanEntryZone();
      return;
    }
    if (!this.planEntryZonePrimitive) {
      this.planEntryZonePrimitive = new PlanEntryZonePrimitive();
      series.attachPrimitive(this.planEntryZonePrimitive);
    }
    this.planEntryZonePrimitive.setZone(zone);
  }

  private clearPlanEntryZone(): void {
    const series = this.deps.getMainSeries();
    if (this.planEntryZonePrimitive && series) {
      series.detachPrimitive(this.planEntryZonePrimitive);
    }
    this.planEntryZonePrimitive = null;
  }

  /** Applies price overlays. */
  applyPriceOverlays(overlays: PriceOverlay[]): number {
    const series = this.deps.getMainSeries();
    if (!series) return 0;
    if (this.patternLineSeries !== series) {
      this.patternLineByKey.clear();
      this.patternLineSeries = series;
    }
    const desired = new Map<
      string,
      {
        source: PriceOverlay['source'];
        price: number;
        color: string;
        lineWidth: 1 | 2 | 3 | 4;
        lineStyle: import('lightweight-charts').LineStyle;
        title: string;
      }
    >();
    for (const overlay of overlays ?? []) {
      if (!Number.isFinite(overlay.price)) continue;
      const style = patternOverlayStyle(overlay);
      const lineWidth = overlay.source === 'plan' ? 1 : style.lineWidth;
      const key = `${overlay.source}|${overlay.kind}|${overlay.price}|${style.title}|${style.color}|${style.lineStyle}|${lineWidth}`;
      if (desired.has(key)) continue;
      desired.set(key, {
        source: overlay.source,
        price: overlay.price,
        color: style.color,
        lineWidth,
        lineStyle: style.lineStyle,
        title: style.title,
      });
    }
    for (const [key, line] of this.patternLineByKey) {
      if (!desired.has(key)) {
        series.removePriceLine(line);
        this.patternLineByKey.delete(key);
      }
    }
    for (const [key, spec] of desired) {
      const existing = this.patternLineByKey.get(key);
      const lineOptions = {
        title: spec.title,
        color: spec.color,
        lineWidth: spec.lineWidth,
        lineStyle: spec.lineStyle,
        axisLabelVisible: true,
        axisLabelColor: spec.color,
        axisLabelTextColor: this.deps.axisLabelTextColor(),
      };
      if (existing) {
        existing.applyOptions(lineOptions);
        continue;
      }
      const line = series.createPriceLine({
        price: spec.price,
        ...lineOptions,
      });
      this.patternLineByKey.set(key, line);
    }
    this.patternLines = Array.from(this.patternLineByKey.values());
    return this.patternLines.length;
  }

  /** Applies pattern trendlines. */
  applyPatternTrendlines(
    trendlines: PatternTrendlineOverlay[],
    candles: OhlcCandle[],
    options?: PatternTrendlinePaintOptions,
  ): number {
    const chart = this.deps.getChart();
    if (!chart) {
      this.discardPatternShapeSeriesRefs();
      return 0;
    }
    this.syncPatternShapeChart(chart);
    const color = patternShapeColorForBias(options?.bias);
    const desired = new Map<
      string,
      {
        points: NonNullable<ReturnType<typeof buildPatternTrendlineSeriesData>>;
        lineStyle: import('lightweight-charts').LineStyle;
      }
    >();
    for (const trendline of trendlines) {
      const points = buildPatternTrendlineSeriesData(trendline, candles, {
        patternSpan: options?.patternSpan,
        viewport: options?.viewport,
      });
      if (!points) {
        continue;
      }
      const lineStyle = patternTrendlineLineStyle(trendline.label);
      const key = `tl|${color}|${lineStyle}|${JSON.stringify(points)}`;
      if (desired.has(key)) continue;
      desired.set(key, { points, lineStyle });
    }
    for (const [key, series] of this.patternTrendlineByKey) {
      if (!desired.has(key)) {
        chart.removeSeries(series);
        this.patternTrendlineByKey.delete(key);
      }
    }
    for (const [key, spec] of desired) {
      if (this.patternTrendlineByKey.has(key)) continue;
      const series = chart.addSeries(LineSeries, {
        color,
        lineWidth: 3,
        lineStyle: spec.lineStyle,
        lastValueVisible: false,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
      });
      series.setData(spec.points);
      this.patternTrendlineByKey.set(key, series);
    }
    this.applyPatternExitPoint(chart, color, options?.exitPoint ?? null);
    return (
      this.patternTrendlineByKey.size + (this.patternExitPointSeries ? 1 : 0)
    );
  }

  private applyPatternExitPoint(
    chart: IChartApi,
    color: string,
    exitPoint: { time: UTCTimestamp; price: number } | null,
  ): void {
    const key =
      exitPoint != null
        ? `exit|${color}|${exitPoint.time}|${exitPoint.price}`
        : null;
    if (key === this.patternExitPointKey) {
      return;
    }
    if (this.patternExitPointSeries) {
      chart.removeSeries(this.patternExitPointSeries);
      this.patternExitPointSeries = null;
    }
    this.patternExitPointKey = null;
    if (exitPoint == null || key == null) {
      return;
    }
    const marker = chart.addSeries(LineSeries, {
      color,
      lineWidth: 1,
      lastValueVisible: false,
      priceLineVisible: false,
      crosshairMarkerVisible: true,
      pointMarkersVisible: true,
      pointMarkersRadius: 7,
    });
    marker.setData([{ time: exitPoint.time, value: exitPoint.price }]);
    this.patternExitPointSeries = marker;
    this.patternExitPointKey = key;
  }

  /** Applies pattern markers. */
  applyPatternMarkers(
    markers: FamilyPrimitive[],
    candles: OhlcCandle[],
    options?: PatternTrendlinePaintOptions,
  ): number {
    const chart = this.deps.getChart();
    if (!chart) {
      return 0;
    }
    this.syncPatternShapeChart(chart);
    const color = patternShapeColorForBias(options?.bias);
    const desired = new Map<
      string,
      { time: UTCTimestamp; value: number; radius: number }
    >();
    for (const marker of markers) {
      if (marker.barIndex < 0 || marker.barIndex >= candles.length) {
        continue;
      }
      const candle = candles[marker.barIndex];
      if (!candle) {
        continue;
      }
      const time = openTimeMsToUtcTimestamp(candle.open_time) as UTCTimestamp;
      const radius = marker.kind === 'swing_marker' ? 8 : 6;
      const key = `mk|${color}|${radius}|${time}|${marker.price}`;
      if (desired.has(key)) continue;
      desired.set(key, { time, value: marker.price, radius });
    }
    for (const [key, series] of this.patternMarkerByKey) {
      if (!desired.has(key)) {
        chart.removeSeries(series);
        this.patternMarkerByKey.delete(key);
      }
    }
    for (const [key, spec] of desired) {
      if (this.patternMarkerByKey.has(key)) continue;
      const series = chart.addSeries(LineSeries, {
        color,
        lineWidth: 2,
        lastValueVisible: false,
        priceLineVisible: false,
        crosshairMarkerVisible: true,
        pointMarkersVisible: true,
        pointMarkersRadius: spec.radius,
      });
      series.setData([{ time: spec.time, value: spec.value }]);
      this.patternMarkerByKey.set(key, series);
    }
    return this.patternMarkerByKey.size;
  }

  private syncPatternShapeChart(chart: IChartApi): void {
    if (this.patternShapeChart === chart) {
      return;
    }
    this.patternTrendlineByKey.clear();
    this.patternMarkerByKey.clear();
    this.patternExitPointSeries = null;
    this.patternExitPointKey = null;
    this.patternShapeChart = chart;
  }

  private discardPatternShapeSeriesRefs(): void {
    this.patternTrendlineByKey.clear();
    this.patternMarkerByKey.clear();
    this.patternExitPointSeries = null;
    this.patternExitPointKey = null;
    this.patternShapeChart = null;
  }

  private clearPatternTrendlines(): void {
    const chart = this.deps.getChart();
    if (chart) {
      for (const series of this.patternTrendlineByKey.values()) {
        chart.removeSeries(series);
      }
      if (this.patternExitPointSeries) {
        chart.removeSeries(this.patternExitPointSeries);
      }
      this.clearPatternMarkers();
    }
    this.patternTrendlineByKey.clear();
    this.patternExitPointSeries = null;
    this.patternExitPointKey = null;
    this.patternShapeChart = null;
  }

  private clearPatternMarkers(): void {
    const chart = this.deps.getChart();
    if (chart) {
      for (const series of this.patternMarkerByKey.values()) {
        chart.removeSeries(series);
      }
    }
    this.patternMarkerByKey.clear();
  }
}
