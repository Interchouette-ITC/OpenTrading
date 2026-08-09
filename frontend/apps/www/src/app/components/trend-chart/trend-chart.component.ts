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
  CHART_FALLBACK_HEIGHT,
  CHART_FALLBACK_WIDTH,
  DEFAULT_CHART_INTERVAL,
  MIN_CHART_HEIGHT,
  TREND_REFRESH_MS,
} from '../../core/constants/chart.constants';
import {
  ChartService,
  type ChartPoint,
} from '../../core/chart/load/chart.service';
import { formatPriceAxis } from '../../core/shell/number-format.util';
import type { MarketType } from '../../core/market/market-type.util';

/**
 * Small trend (sparkline) chart. Uses SVG for a simple line; no external chart lib.
 * Fetches OHLC via ChartService when symbol and exchangeId are set.
 */
@Component({
  selector: 'app-trend-chart',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './trend-chart.component.html',
  styleUrl: './trend-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrendChartComponent implements AfterViewInit {
  private readonly chartService = inject(ChartService);
  protected readonly containerRef =
    viewChild<ElementRef<HTMLDivElement>>('container');

  /** Symbol to load (e.g. BTCUSDT). */
  readonly symbol = input.required<string>();
  /** Exchange id for OHLC request. */
  readonly exchangeId = input.required<number>();
  readonly marketType = input.required<MarketType>();
  /** Candle interval (e.g. 1d, 1h). */
  readonly interval = input<string>(DEFAULT_CHART_INTERVAL);
  /** Number of candles to fetch. */
  readonly limit = input<number>(24);

  protected readonly points = signal<ChartPoint[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  /** SVG path d attribute for the trend line. */
  protected readonly pathD = signal<string>('');
  protected readonly minValue = signal<number | null>(null);
  protected readonly maxValue = signal<number | null>(null);
  protected readonly firstTime = signal<number | null>(null);
  protected readonly lastTime = signal<number | null>(null);
  /** ViewBox and dimensions derived from data for scaling. */
  protected readonly viewBox = signal<string>('0 0 100 40');
  protected readonly width = signal<number>(100);
  protected readonly height = signal<number>(40);

  protected readonly formatPriceAxis = formatPriceAxis;
  protected readonly chartRightPadding = 40;
  protected readonly gridLineIndices = [0, 1, 2, 3];

  /** Y position for the i-th horizontal grid line (0..3 for 4 lines, 5 sections). */
  protected gridLineY(i: number): number {
    const h = this.height();
    const padding = 2;
    const chartH = h - 2 * padding;
    const step = chartH / (this.gridLineIndices.length + 1);
    return padding + step * (i + 1);
  }

  protected formatChartDate(ts: number): string {
    const d = new Date(ts * 1000);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
    });
  }

  /** Constructs the instance. */
  constructor() {
    effect((onCleanup) => {
      const sym = this.symbol();
      const exId = this.exchangeId();
      const marketType = this.marketType();
      if (!sym || exId == null) {
        this.points.set([]);
        this.loading.set(false);
        this.updatePath([]);
        return;
      }
      let cancelled = false;
      onCleanup(() => {
        cancelled = true;
      });
      this.loading.set(true);
      this.error.set(false);
      const sub = this.chartService
        .getTrendPoints(sym, exId, marketType, this.interval(), this.limit())
        .subscribe({
          next: (data) => {
            if (cancelled) return;
            this.points.set(data);
            this.loading.set(false);
            this.error.set(data.length === 0);
            this.updatePath(data);
            setTimeout(() => this.measureContainer(), 0);
          },
          error: () => {
            if (cancelled) return;
            this.loading.set(false);
            this.error.set(true);
            this.updatePath([]);
          },
        });
      const timerId = setInterval(() => {
        if (cancelled) return;
        this.chartService
          .getTrendPoints(sym, exId, marketType, this.interval(), this.limit())
          .subscribe({
            next: (data) => {
              if (cancelled) return;
              this.points.set(data);
              this.error.set(data.length === 0);
              this.updatePath(data);
            },
          });
      }, TREND_REFRESH_MS);
      onCleanup(() => {
        cancelled = true;
        sub.unsubscribe();
        clearInterval(timerId);
      });
    });
  }

  /** Lifecycle: ngAfterViewInit. */
  ngAfterViewInit(): void {
    this.measureContainer();
  }

  private measureContainer(): void {
    const el = this.containerRef()?.nativeElement;
    if (el) {
      const rect = el.getBoundingClientRect();
      const w = rect.width || CHART_FALLBACK_WIDTH;
      const h = Math.max(
        MIN_CHART_HEIGHT,
        rect.height || CHART_FALLBACK_HEIGHT,
      );
      this.width.set(w);
      this.height.set(h);
      this.viewBox.set(`0 0 ${w} ${h}`);
      const pts = this.points();
      if (pts.length > 0) this.updatePathWithSize(pts, w, h);
    }
  }

  private updatePath(data: ChartPoint[]): void {
    this.updatePathWithSize(data, this.width(), this.height());
  }

  private updatePathWithSize(data: ChartPoint[], w: number, h: number): void {
    if (data.length === 0) {
      this.pathD.set('');
      this.minValue.set(null);
      this.maxValue.set(null);
      this.firstTime.set(null);
      this.lastTime.set(null);
      return;
    }
    const min = Math.min(...data.map((p) => p.value));
    const max = Math.max(...data.map((p) => p.value));
    this.minValue.set(min);
    this.maxValue.set(max);
    this.firstTime.set(data[0].time);
    this.lastTime.set(data[data.length - 1].time);
    const range = max - min || 1;
    const padding = 2;
    const right = this.chartRightPadding;
    const chartW = w - padding - right;
    const xScale = data.length > 1 ? chartW / (data.length - 1) : 0;
    const yScale = (h - 2 * padding) / range;
    const points = data.map((p, i) => {
      const x = padding + i * xScale;
      const y = h - padding - (p.value - min) * yScale;
      return `${x},${y}`;
    });
    this.pathD.set(`M ${points.join(' L ')}`);
  }
}
