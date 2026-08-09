// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import {
  createChart,
  ColorType,
  LineStyle,
  type IChartApi,
} from 'lightweight-charts';
import type { ChartThemeColors } from '../../constants/colors';
import {
  CHART_RIGHT_OFFSET_BARS,
  CHART_RIGHT_PRICE_SCALE_MIN_WIDTH,
} from '../../constants/chart.constants';
import { ChartThemeService } from './chart-theme.service';

export interface ChartCoreCreateOptions {
  /** Explicit width/height. Falls back to container client size when omitted. */
  width?: number;
  height?: number;
  /** Whether the time axis (X) is visible. Defaults to true. */
  showTimeAxis?: boolean;
  /** Whether the right price scale itself is visible. Defaults to true. */
  rightPriceScaleVisible?: boolean;
}

/** Base Lightweight Charts options for center/price charts. */
export function buildChartCoreBaseOptions(
  width: number,
  height: number,
  showTimeAxis: boolean,
  rightPriceScaleVisible: boolean,
  colors: ChartThemeColors,
) {
  return {
    localization: { locale: 'en-US' as const },
    layout: {
      background: { type: ColorType.Solid, color: 'transparent' as const },
      textColor: colors.layoutText,
      attributionLogo: false,
      fontSize: 10,
    },
    grid: {
      vertLines: {
        visible: true,
        color: colors.grid,
        style: LineStyle.Solid,
      },
      horzLines: {
        visible: true,
        color: colors.grid,
        style: LineStyle.Solid,
      },
    },
    width,
    height,
    handleScale: { axisPressedMouseMove: { time: false, price: true } },
    timeScale: {
      visible: showTimeAxis,
      timeVisible: true,
      secondsVisible: false,
      shiftVisibleRangeOnNewBar: false,
      rightOffset: CHART_RIGHT_OFFSET_BARS,
    },
    rightPriceScale: {
      visible: rightPriceScaleVisible,
      borderColor: colors.scaleBorder,
      scaleMargins: { top: 0, bottom: 0 },
      minimumWidth: CHART_RIGHT_PRICE_SCALE_MIN_WIDTH,
    },
  } as const;
}

/** Creates IChartApi instances with theme-aware base options. */
@Injectable({
  providedIn: 'root',
})
export class ChartCoreService {
  private readonly chartTheme = inject(ChartThemeService);

  /** Builds a chart in `container` with optional size and axis visibility. */
  createChart(
    container: HTMLElement,
    options: ChartCoreCreateOptions = {},
  ): IChartApi {
    const width = options.width ?? container.clientWidth ?? 0;
    const height = options.height ?? container.clientHeight ?? 0;
    const showTimeAxis = options.showTimeAxis ?? true;
    const rightPriceScaleVisible = options.rightPriceScaleVisible ?? true;
    const colors = this.chartTheme.chartColors();
    return createChart(
      container,
      buildChartCoreBaseOptions(
        width,
        height,
        showTimeAxis,
        rightPriceScaleVisible,
        colors,
      ),
    );
  }
}
