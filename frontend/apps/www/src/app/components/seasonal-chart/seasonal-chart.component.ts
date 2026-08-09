// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  ChangeDetectionStrategy,
  input,
  signal,
  effect,
  inject,
  viewChild,
  ElementRef,
  AfterViewInit,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  CALENDAR_DAYS_PER_YEAR,
  CHART_FALLBACK_HEIGHT,
  CHART_FALLBACK_WIDTH,
  MIN_CHART_HEIGHT,
  MIN_POINTS_PER_YEAR,
  MS_PER_DAY,
  SEASONAL_OHLC_LIMIT,
} from '../../core/constants/chart.constants';
import { ChartService } from '../../core/chart/load/chart.service';
import type { MarketType } from '../../core/market/market-type.util';
import { formatPriceAxis } from '../../core/shell/number-format.util';

/** One point in a seasonal series: day of year (0–364) and close price. */
export interface SeasonalPoint {
  dayOfYear: number;
  value: number;
}

/** One seasonal series: year and its day-of-year points. */
export interface SeasonalSeries {
  year: number;
  points: SeasonalPoint[];
}

/** Returns two previous years and the current calendar year (ascending). */
function getSeasonalYears(): [number, number, number] {
  const y = new Date().getFullYear();
  return [y - 2, y - 1, y];
}

/**
 * Seasonal (saisonniers) overlay chart. Fetches 1d OHLC, groups by year,
 * plots current year and two previous years on shared day-of-year x-axis.
 */
@Component({
  selector: 'app-seasonal-chart',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './seasonal-chart.component.html',
  styleUrl: './seasonal-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SeasonalChartComponent implements AfterViewInit {
  private readonly chartService = inject(ChartService);
  protected readonly containerRef =
    viewChild<ElementRef<HTMLDivElement>>('container');
  protected readonly plotAreaRef =
    viewChild<ElementRef<HTMLDivElement>>('plotArea');

  readonly symbol = input.required<string>();
  readonly exchangeId = input.required<number>();
  readonly marketType = input.required<MarketType>();

  protected readonly series = signal<SeasonalSeries[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  /** SVG path d per year (two previous years then current). */
  protected readonly pathByYear = signal<Record<number, string>>({});
  protected readonly minValue = signal<number | null>(null);
  protected readonly maxValue = signal<number | null>(null);
  protected readonly viewBox = signal<string>('0 0 100 40');
  protected readonly width = signal<number>(100);
  protected readonly height = signal<number>(40);

  protected readonly formatPriceAxis = formatPriceAxis;
  protected readonly gridLineIndices = [0, 1, 2, 3];
  /** Two previous years then current (for template loop). */
  protected readonly yearsToShow = getSeasonalYears();

  /** Constructs the instance. */
  constructor() {
    effect((onCleanup) => {
      const sym = this.symbol();
      const exId = this.exchangeId();
      const marketType = this.marketType();
      if (!sym || exId == null) {
        this.series.set([]);
        this.loading.set(false);
        this.clearPaths();
        return;
      }
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      this.loading.set(true);
      this.error.set(false);
      const sub = this.chartService
        .getOhlcDaily(sym, exId, SEASONAL_OHLC_LIMIT, marketType)
        .subscribe({
          next: (candles) => {
            if (cancelled) return;
            const grouped = this.groupByYear(candles);
            this.series.set(grouped);
            this.loading.set(false);
            const totalPoints = grouped.reduce(
              (s, g) => s + g.points.length,
              0,
            );
            this.error.set(totalPoints < MIN_POINTS_PER_YEAR);
            setTimeout(() => {
              if (!cancelled) this.measureAndUpdatePaths(grouped);
            }, 0);
          },
          error: () => {
            if (cancelled) return;
            this.loading.set(false);
            this.error.set(true);
            this.clearPaths();
          },
        });
      onCleanup(() => {
        cancelled = true;
        sub.unsubscribe();
      });
    });
  }

  /** Lifecycle: ngAfterViewInit. */
  ngAfterViewInit(): void {
    const grouped = this.series();
    if (grouped.length > 0) this.measureAndUpdatePaths(grouped);
  }

  private groupByYear(
    candles: { open_time: number; close: number }[],
  ): SeasonalSeries[] {
    const years = getSeasonalYears();
    const byYear = new Map<number, SeasonalPoint[]>();
    for (const c of candles) {
      const d = new Date(c.open_time);
      const year = d.getFullYear();
      if (!years.includes(year)) continue;
      const first = new Date(year, 0, 1);
      const dayOfYear = Math.floor(
        (d.getTime() - first.getTime()) / MS_PER_DAY,
      );
      if (dayOfYear < 0 || dayOfYear >= CALENDAR_DAYS_PER_YEAR) continue;
      const list = byYear.get(year) ?? [];
      list.push({ dayOfYear, value: c.close });
      byYear.set(year, list);
    }
    const result: SeasonalSeries[] = [];
    for (const year of years) {
      const points = byYear.get(year) ?? [];
      if (points.length < MIN_POINTS_PER_YEAR) continue;
      points.sort((a, b) => a.dayOfYear - b.dayOfYear);
      result.push({ year, points });
    }
    return result;
  }

  private measureAndUpdatePaths(grouped: SeasonalSeries[]): void {
    const plotEl = this.plotAreaRef()?.nativeElement;
    const containerEl = this.containerRef()?.nativeElement;
    const rect =
      plotEl?.getBoundingClientRect() ?? containerEl?.getBoundingClientRect();
    const w = rect ? rect.width || CHART_FALLBACK_WIDTH : CHART_FALLBACK_WIDTH;
    const h = rect
      ? Math.max(MIN_CHART_HEIGHT, rect.height || CHART_FALLBACK_HEIGHT)
      : CHART_FALLBACK_HEIGHT;
    this.width.set(w);
    this.height.set(h);
    this.viewBox.set(`0 0 ${w} ${h}`);
    const allValues = grouped.flatMap((g) => g.points.map((p) => p.value));
    const min = allValues.length ? Math.min(...allValues) : 0;
    const max = allValues.length ? Math.max(...allValues) : 1;
    this.minValue.set(min);
    this.maxValue.set(max);
    const padding = 2;
    const chartW = w - 2 * padding;
    const range = max - min || 1;
    const yScale = (h - 2 * padding) / range;

    const toPath = (points: SeasonalPoint[]): string => {
      if (points.length === 0) return '';
      const xScale = chartW / (CALENDAR_DAYS_PER_YEAR - 1);
      const pts = points
        .map((p) => {
          const x = padding + p.dayOfYear * xScale;
          const y = h - padding - (p.value - min) * yScale;
          return `${x},${y}`;
        })
        .join(' L ');
      return `M ${pts}`;
    };

    const getPoints = (y: number) =>
      grouped.find((g) => g.year === y)?.points ?? [];
    const record: Record<number, string> = {};
    for (const y of getSeasonalYears()) {
      record[y] = toPath(getPoints(y));
    }
    this.pathByYear.set(record);
  }

  private clearPaths(): void {
    this.pathByYear.set({});
    this.minValue.set(null);
    this.maxValue.set(null);
  }

  /** Y position for the i-th horizontal grid line (0..3 for 4 lines, 5 sections). */
  protected gridLineY(i: number): number {
    const h = this.height();
    const padding = 2;
    const chartH = h - 2 * padding;
    const step = chartH / (this.gridLineIndices.length + 1);
    return padding + step * (i + 1);
  }

  protected hasData(): boolean {
    return Object.values(this.pathByYear()).some((d) => d.length > 0);
  }
}
