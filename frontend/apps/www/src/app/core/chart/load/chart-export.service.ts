// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { firstValueFrom } from 'rxjs';
import { type IChartApi } from 'lightweight-charts';
import {
  CENTER_SECTIONS_OHLC_LIMIT,
  DEFAULT_CHART_INTERVAL,
} from '../../constants/chart.constants';
import { delayMs, CAPTURE_DELAY_MS } from '../../shell/delay.util';
import type { MarketType } from '../../market/market-type.util';
import { ChartService, type OhlcCandle } from './chart.service';
import type { ExportableChartType } from '../../types/center-chart.types';
import { createExportChartScaleAdapter } from '../scale/chart-scale-actions.service';
import { HiddenChartBuilderService } from './hidden-chart-builder.service';
import { ChartScaleActionsService } from '../scale/chart-scale-actions.service';

export interface ChartExportParams {
  symbol: string;
  exchangeId: number;
  marketType: MarketType;
  /** API interval (e.g. 1d, 1h, 15m). */
  intervalApi: string;
  /** Chart type to render (price, volume, rsi, macd, etc.). */
  chartType: ExportableChartType;
  width?: number;
  height?: number;
}

/** Chart and the main series (first added) for Y-scale updates. */
interface ChartWithMainSeries {
  chart: IChartApi;
  mainSeries: {
    priceScale(): { setVisibleRange(r: { from: number; to: number }): void };
  } | null;
}

const HIDDEN_SECTION_WIDTH = 970;
const HIDDEN_SECTION_HEIGHT = 600;

/**
 * Renders a chart into a hidden container, applies time/price range, captures the canvas as PNG and returns a Blob.
 */
@Injectable({
  providedIn: 'root',
})
export class ChartExportService {
  private readonly chartService = inject(ChartService);
  private readonly document = inject(DOCUMENT);
  private readonly hiddenChartBuilder = inject(HiddenChartBuilderService);
  private readonly chartScaleActions = inject(ChartScaleActionsService);

  /** Fetches OHLC, renders a hidden chart, auto-scales, and returns a PNG blob. */
  async exportChart(
    params: ChartExportParams,
    hostElement: HTMLElement | null,
  ): Promise<Blob> {
    const width = params.width ?? HIDDEN_SECTION_WIDTH;
    const height = params.height ?? HIDDEN_SECTION_HEIGHT;
    const container = this.getOrCreateHiddenContainer(
      hostElement,
      width,
      height,
    );
    this.document.documentElement.classList.add('chart-export-active');
    container.classList.add('chart-export-service__capturing');
    try {
      const limit = this.computeCandleLimit();
      const candles = await firstValueFrom(
        this.chartService.getOhlc(
          params.symbol,
          params.exchangeId,
          params.marketType,
          params.intervalApi,
          limit,
        ),
      );
      if (candles.length === 0) {
        throw new Error('No OHLC data for chart');
      }

      const chartWithSeries = this.buildChart(
        params.chartType,
        container,
        candles,
        width,
        height,
        params.intervalApi ?? DEFAULT_CHART_INTERVAL,
      );
      const chart = chartWithSeries.chart;

      await new Promise<void>((r) => requestAnimationFrame(() => r()));

      if (chartWithSeries.mainSeries) {
        const adapter = createExportChartScaleAdapter(
          chartWithSeries.chart,
          chartWithSeries.mainSeries,
          params.chartType,
          candles,
          params.symbol,
          params.exchangeId,
          params.intervalApi ?? DEFAULT_CHART_INTERVAL,
        );
        if (adapter) {
          this.chartScaleActions.applyAuto(adapter);
        }
      }

      await delayMs(CAPTURE_DELAY_MS);

      const canvases = Array.from(
        container.querySelectorAll<HTMLCanvasElement>('canvas'),
      );
      if (canvases.length === 0) {
        chart.remove();
        throw new Error('Chart canvas not found');
      }
      const blob =
        canvases.length === 1
          ? await this.canvasToBlob(canvases[0])
          : await this.compositeCanvasesToBlob(container, canvases);
      chart.remove();
      return blob;
    } finally {
      container.classList.remove('chart-export-service__capturing');
      this.document.documentElement.classList.remove('chart-export-active');
    }
  }

  /** Returns the OHLC limit used for export, equal to center sections' limit. */
  private computeCandleLimit(): number {
    return CENTER_SECTIONS_OHLC_LIMIT;
  }

  private buildChart(
    chartType: ExportableChartType,
    container: HTMLElement,
    candles: OhlcCandle[],
    width: number,
    height: number,
    intervalApi: string,
  ): ChartWithMainSeries {
    const { chart, mainSeries } = this.hiddenChartBuilder.buildChart(
      chartType,
      container,
      candles,
      width,
      height,
      intervalApi,
    );
    return { chart, mainSeries };
  }

  private getOrCreateHiddenContainer(
    host: HTMLElement | null,
    width: number,
    height: number,
  ): HTMLElement {
    const parent = host ?? this.document.body;
    let container = parent.querySelector(
      '.chart-export-service__hidden',
    ) as HTMLElement | null;
    if (!container) {
      container = this.document.createElement('div');
      container.className = 'chart-export-service__hidden';
      parent.appendChild(container);
    }
    container.style.width = `${width}px`;
    container.style.height = `${height}px`;
    return container;
  }

  private canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
        'image/png',
        1,
      );
    });
  }

  /**
   * Composites all chart canvases (series, grid, time scale, price scale) into one PNG.
   */
  private compositeCanvasesToBlob(
    container: HTMLElement,
    canvases: HTMLCanvasElement[],
  ): Promise<Blob> {
    const w = container.offsetWidth;
    const h = container.offsetHeight;
    if (w <= 0 || h <= 0) {
      return this.canvasToBlob(canvases[0]);
    }
    const off = this.document.createElement('canvas');
    off.width = w;
    off.height = h;
    const ctx = off.getContext('2d', { willReadFrequently: false });
    if (!ctx) {
      return this.canvasToBlob(canvases[0]);
    }
    const containerRect = container.getBoundingClientRect();
    for (const canvas of canvases) {
      const rect = canvas.getBoundingClientRect();
      const dx = rect.left - containerRect.left;
      const dy = rect.top - containerRect.top;
      const dw = Math.min(rect.width, w - dx);
      const dh = Math.min(rect.height, h - dy);
      if (dw <= 0 || dh <= 0) continue;
      ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, dx, dy, dw, dh);
    }
    return this.canvasToBlob(off);
  }
}
