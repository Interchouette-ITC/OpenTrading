// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { type IChartApi } from 'lightweight-charts';
import type { OhlcCandle } from './chart.service';
import type { ExportableChartType } from '../../types/center-chart.types';
import { buildChartForExport } from '../recipes';
import { ChartCoreService } from './chart-core.service';
import { DEFAULT_CHART_INTERVAL } from '../../constants/chart.constants';

export interface HiddenChartResult {
  chart: IChartApi;
  mainSeries: {
    priceScale(): { setVisibleRange(r: { from: number; to: number }): void };
  } | null;
}

/** Builds off-screen charts for export via ChartCoreService and recipes. */
@Injectable({
  providedIn: 'root',
})
export class HiddenChartBuilderService {
  private readonly chartCore = inject(ChartCoreService);

  /** Creates a chart with series for the given type and candle data. */
  buildChart(
    chartType: ExportableChartType,
    container: HTMLElement,
    candles: OhlcCandle[],
    width: number,
    height: number,
    intervalApi: string = DEFAULT_CHART_INTERVAL,
  ): HiddenChartResult {
    const chart = this.chartCore.createChart(container, {
      width,
      height,
      showTimeAxis: true,
      rightPriceScaleVisible: true,
    });

    const mainSeries = buildChartForExport(
      chartType,
      chart,
      candles,
      intervalApi,
    );

    if (!mainSeries) {
      chart.remove();
      throw new Error(`Unsupported chart type: ${chartType}`);
    }

    return { chart, mainSeries };
  }
}
