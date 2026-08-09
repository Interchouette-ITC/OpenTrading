// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, computed, effect, inject } from '@angular/core';
import type { IChartApi } from 'lightweight-charts';
import {
  type ChartThemeColors,
  getChartThemeColors,
} from '../../constants/colors';
import { buildChartLayoutApplyOptions } from './chart-layout-options.util';
import { ThemeService } from '../../shell/theme.service';

/** Supplies theme-aware chart colors and coordinates live chart refresh. */
@Injectable({
  providedIn: 'root',
})
export class ChartThemeService {
  private readonly themeService = inject(ThemeService);
  private readonly refreshers = new Set<() => void>();

  readonly chartColors = computed<ChartThemeColors>(() =>
    getChartThemeColors(this.themeService.theme()),
  );

  /** Re-applies chart options when the shell theme signal changes. */
  constructor() {
    effect(() => {
      this.themeService.theme();
      queueMicrotask(() => this.refreshAllCharts());
    });
  }

  /** Registers a callback invoked on theme change; returns an unregister function. */
  registerRefresher(refresh: () => void): () => void {
    this.refreshers.add(refresh);
    return () => {
      this.refreshers.delete(refresh);
    };
  }

  /** Applies current theme layout colors to an existing chart. */
  applyToChart(chart: IChartApi): void {
    chart.applyOptions(buildChartLayoutApplyOptions(this.chartColors()));
  }

  private refreshAllCharts(): void {
    for (const refresh of this.refreshers) {
      refresh();
    }
  }
}
