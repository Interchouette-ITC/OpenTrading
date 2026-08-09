// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { ChartViewport } from '../types/chart-viewport.types';
import type { OhlcCandle } from '../chart/load/chart.service';
import {
  resolvePatternBarIndex,
  type PatternBarViewport,
} from './pattern-chart-time.util';

export interface PixelPoint {
  x: number;
  y: number;
}

/** Drawable plot area inside a captured chart image. */
export interface PlotRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const PLOT_LEFT_FRAC = 0.02;
const PLOT_TOP_FRAC = 0.04;
const PLOT_WIDTH_FRAC = 0.8;
const PLOT_HEIGHT_FRAC = 0.86;
const VIEWPORT_PRICE_PAD_FRAC = 0.04;

/** Estimates the candle plot rectangle from capture dimensions. */
export function defaultPlotRect(
  imageWidth: number,
  imageHeight: number,
): PlotRect {
  return {
    x: Math.round(imageWidth * PLOT_LEFT_FRAC),
    y: Math.round(imageHeight * PLOT_TOP_FRAC),
    width: Math.round(imageWidth * PLOT_WIDTH_FRAC),
    height: Math.round(imageHeight * PLOT_HEIGHT_FRAC),
  };
}

/** Maps measured chart-container canvas bounds to plot pixels in a capture image. */
export function measurePlotRectFromChartContainer(
  container: HTMLElement,
  imageWidth: number,
  imageHeight: number,
): PlotRect {
  const containerRect = container.getBoundingClientRect();
  if (
    containerRect.width <= 0 ||
    containerRect.height <= 0 ||
    imageWidth <= 0 ||
    imageHeight <= 0
  ) {
    return defaultPlotRect(imageWidth, imageHeight);
  }
  const scaleX = imageWidth / containerRect.width;
  const scaleY = imageHeight / containerRect.height;
  const canvases = Array.from(
    container.querySelectorAll<HTMLCanvasElement>('canvas'),
  );
  let best: {
    left: number;
    top: number;
    right: number;
    bottom: number;
  } | null = null;
  let bestArea = 0;
  for (const canvas of canvases) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < containerRect.width * 0.15) {
      continue;
    }
    const area = rect.width * rect.height;
    if (area > bestArea) {
      bestArea = area;
      best = {
        left: rect.left - containerRect.left,
        top: rect.top - containerRect.top,
        right: rect.right - containerRect.left,
        bottom: rect.bottom - containerRect.top,
      };
    }
  }
  if (!best || bestArea <= 0) {
    return defaultPlotRect(imageWidth, imageHeight);
  }
  return {
    x: Math.max(0, Math.round(best.left * scaleX)),
    y: Math.max(0, Math.round(best.top * scaleY)),
    width: Math.max(1, Math.round((best.right - best.left) * scaleX)),
    height: Math.max(1, Math.round((best.bottom - best.top) * scaleY)),
  };
}

/** Resolves plot rect from optional measured rect or default fractions. */
export function resolvePlotRect(
  imageWidth: number,
  imageHeight: number,
  measured?: PlotRect | null,
): PlotRect {
  if (
    measured &&
    measured.width > 0 &&
    measured.height > 0 &&
    measured.x >= 0 &&
    measured.y >= 0 &&
    measured.x + measured.width <= imageWidth + 1 &&
    measured.y + measured.height <= imageHeight + 1
  ) {
    return measured;
  }
  return defaultPlotRect(imageWidth, imageHeight);
}

function viewportPriceRange(viewport: ChartViewport): {
  low: number;
  high: number;
} {
  const low = viewport.price_low ?? 0;
  const high = viewport.price_high ?? low + 1;
  if (high <= low) {
    return { low, high: low + 1 };
  }
  return { low, high };
}

/** Expands viewport price bounds to include overlay prices with padding. */
export function expandViewportForPrices(
  viewport: ChartViewport,
  prices: number[],
): ChartViewport {
  if (prices.length === 0) {
    return viewport;
  }
  const finite = prices.filter((price) => Number.isFinite(price));
  if (finite.length === 0) {
    return viewport;
  }
  const { low, high } = viewportPriceRange(viewport);
  const minPrice = Math.min(...finite, low);
  const maxPrice = Math.max(...finite, high);
  const span = Math.max(maxPrice - minPrice, 1);
  const pad = span * VIEWPORT_PRICE_PAD_FRAC;
  return {
    ...viewport,
    price_low: minPrice - pad,
    price_high: maxPrice + pad,
  };
}

/** Maps a vision bar index (0..bar_count-1) to x in plot pixels. */
export function barIndexToX(
  barIndex: number,
  viewport: ChartViewport,
  plotRect: PlotRect,
): number {
  const span = Math.max(1, (viewport.bar_count ?? 1) - 1);
  const ratio = Math.max(0, Math.min(1, barIndex / span));
  return plotRect.x + ratio * plotRect.width;
}

/** Maps a price to y in plot pixels (high price at top). */
export function priceToY(
  price: number,
  viewport: ChartViewport,
  plotRect: PlotRect,
): number {
  const { low, high } = viewportPriceRange(viewport);
  const ratio = (price - low) / (high - low);
  return plotRect.y + (1 - ratio) * plotRect.height;
}

/** Maps bar index and price to pixel coordinates. */
export function barPriceToPixel(
  barIndex: number,
  price: number,
  viewport: ChartViewport,
  plotRect: PlotRect,
): PixelPoint {
  return {
    x: barIndexToX(barIndex, viewport, plotRect),
    y: priceToY(price, viewport, plotRect),
  };
}

function toBarViewport(viewport: ChartViewport): PatternBarViewport {
  return {
    barOffset: viewport.bar_offset,
    barCount: viewport.bar_count,
    lastCandleIndex: viewport.last_candle_index,
  };
}

/** Maps vision bar index or unix time to visible 0..N-1 index for pixel X. */
export function visibleBarIndexForPixel(
  time: number,
  candles: OhlcCandle[],
  viewport: ChartViewport,
): number {
  const barCount = viewport.bar_count ?? 1;
  const maxVisible =
    viewport.last_candle_index != null
      ? Math.max(0, viewport.last_candle_index)
      : Math.max(0, barCount - 1);
  if (!Number.isFinite(time)) {
    return 0;
  }
  if (time < 1e9) {
    return Math.max(0, Math.min(maxVisible, Math.round(time)));
  }
  const absIndex = resolvePatternBarIndex(
    time,
    candles,
    toBarViewport(viewport),
  );
  const offset = viewport.bar_offset ?? 0;
  return Math.max(0, Math.min(maxVisible, absIndex - offset));
}

/** Maps a line endpoint time/price to pixels using the visible bar index. */
export function patternLineEndpointToPixel(
  time: number,
  price: number,
  candles: OhlcCandle[],
  viewport: ChartViewport,
  plotRect: PlotRect,
): PixelPoint {
  const visibleIndex = visibleBarIndexForPixel(time, candles, viewport);
  return barPriceToPixel(visibleIndex, price, viewport, plotRect);
}
