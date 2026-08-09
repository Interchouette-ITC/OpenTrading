// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  ChangeDetectionStrategy,
  input,
  signal,
  effect,
  inject,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subscription } from 'rxjs';
import { ChartService } from '../../core/chart/load/chart.service';
import type { MarketType } from '../../core/market/market-type.util';
import { formatChange } from '../../core/shell/number-format.util';

/** Period keys shown in the panel (order). */
const PERIOD_KEYS = ['1D', '1W', '1M', '3M', '6M', '1Y'] as const;

/** Percent change per period (null when not enough data). */
export type PerformanceData = Partial<
  Record<(typeof PERIOD_KEYS)[number], number>
>;

/** Interval for refreshing performance data (30 min). */
const PERF_REFRESH_MS = 1_800_000;

/**
 * Panel that shows percentage change over 1D, 1W, 1M, 3M, 6M, 1Y.
 * Fetches precomputed performance from backend; no client-side calculation.
 */
@Component({
  selector: 'app-performance-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './performance-panel.component.html',
  styleUrl: './performance-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PerformancePanelComponent {
  private readonly chartService = inject(ChartService);

  readonly symbol = input.required<string>();
  readonly exchangeId = input.required<number>();
  readonly marketType = input.required<MarketType>();
  /** 1D change% from live ticker (detail), used instead of OHLC-computed 1D. */
  readonly oneDayChangePercent = input<number | null | undefined>(null);

  protected readonly loading = signal(true);
  protected readonly error = signal(false);
  private readonly baseData = signal<PerformanceData>({});

  protected readonly data = computed(() =>
    this.mergeWithOneDayTicker(this.baseData()),
  );

  protected readonly periods = PERIOD_KEYS;
  protected readonly formatChange = formatChange;

  /** Constructs the instance. */
  constructor() {
    effect((onCleanup) => {
      const sym = this.symbol();
      const exId = this.exchangeId();
      const marketType = this.marketType();
      if (!sym || exId == null) {
        this.baseData.set({});
        this.loading.set(false);
        return;
      }
      let cancelled = false;
      let refreshSub: Subscription | null = null;
      onCleanup(() => {
        cancelled = true;
      });
      this.loading.set(true);
      this.error.set(false);
      const applyData = (
        data: Record<string, number>,
        clearLoading = false,
      ) => {
        if (cancelled) return;
        if (clearLoading) this.loading.set(false);
        this.baseData.set(data as PerformanceData);
        this.error.set(
          Object.keys(this.mergeWithOneDayTicker(data as PerformanceData))
            .length === 0,
        );
      };
      const sub = this.chartService
        .getPerformance(sym, exId, marketType)
        .subscribe({
          next: (data) => applyData(data, true),
          error: () => {
            if (cancelled) return;
            this.loading.set(false);
            this.error.set(true);
            this.baseData.set({});
          },
        });
      const timerId = setInterval(() => {
        if (cancelled) return;
        refreshSub?.unsubscribe();
        refreshSub = this.chartService
          .getPerformance(sym, exId, marketType)
          .subscribe({
            next: (data) => applyData(data),
          });
      }, PERF_REFRESH_MS);
      onCleanup(() => {
        cancelled = true;
        refreshSub?.unsubscribe();
        sub.unsubscribe();
        clearInterval(timerId);
      });
    });
  }

  private mergeWithOneDayTicker(base: PerformanceData): PerformanceData {
    const oneDay = this.oneDayChangePercent();
    if (oneDay == null || !Number.isFinite(oneDay)) return base;
    return {
      ...base,
      '1D': oneDay,
    };
  }

  protected pctClass(pct: number | null | undefined): string {
    if (pct == null || !Number.isFinite(pct)) return '';
    return pct >= 0 ? 'detail__value--up' : 'detail__value--down';
  }

  protected cardUp(pct: number | null | undefined): boolean {
    return pct != null && Number.isFinite(pct) && pct > 0;
  }

  protected cardDown(pct: number | null | undefined): boolean {
    return pct != null && Number.isFinite(pct) && pct < 0;
  }

  protected cardNoData(pct: number | null | undefined): boolean {
    return pct == null || !Number.isFinite(pct);
  }
}
