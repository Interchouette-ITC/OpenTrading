// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  barIndexToX,
  barPriceToPixel,
  defaultPlotRect,
  expandViewportForPrices,
  measurePlotRectFromChartContainer,
  priceToY,
  visibleBarIndexForPixel,
} from './pattern-viewport-pixel.util';

const viewport = {
  bar_offset: 10,
  bar_count: 100,
  price_low: 50_000,
  price_high: 70_000,
};

describe('pattern-viewport-pixel', () => {
  it('defaultPlotRect scales with image size', () => {
    const rect = defaultPlotRect(800, 400);
    expect(rect.width).toBeGreaterThan(0);
    expect(rect.height).toBeGreaterThan(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(800);
    expect(rect.y + rect.height).toBeLessThanOrEqual(400);
  });

  it('maps bar 0 and last bar to plot edges', () => {
    const plot = { x: 10, y: 20, width: 500, height: 300 };
    expect(barIndexToX(0, viewport, plot)).toBe(10);
    expect(barIndexToX(99, viewport, plot)).toBe(510);
  });

  it('maps high price to top and low price to bottom', () => {
    const plot = { x: 0, y: 0, width: 100, height: 200 };
    expect(priceToY(70_000, viewport, plot)).toBe(0);
    expect(priceToY(50_000, viewport, plot)).toBe(200);
  });

  it('barPriceToPixel combines bar and price', () => {
    const plot = defaultPlotRect(640, 480);
    const point = barPriceToPixel(50, 60_000, viewport, plot);
    expect(point.x).toBeGreaterThan(plot.x);
    expect(point.y).toBeGreaterThan(plot.y);
    expect(point.y).toBeLessThan(plot.y + plot.height);
  });

  it('expandViewportForPrices pads beyond visible band', () => {
    const expanded = expandViewportForPrices(viewport, [45_000, 75_000]);
    expect(expanded.price_low).toBeLessThan(50_000);
    expect(expanded.price_high).toBeGreaterThan(70_000);
  });

  it('measurePlotRectFromChartContainer uses largest canvas', () => {
    const container = document.createElement('div');
    Object.defineProperty(container, 'getBoundingClientRect', {
      value: () => ({
        left: 0,
        top: 0,
        right: 800,
        bottom: 400,
        width: 800,
        height: 400,
      }),
    });
    const main = document.createElement('canvas');
    Object.defineProperty(main, 'getBoundingClientRect', {
      value: () => ({
        left: 0,
        top: 0,
        right: 640,
        bottom: 380,
        width: 640,
        height: 380,
      }),
    });
    const scale = document.createElement('canvas');
    Object.defineProperty(scale, 'getBoundingClientRect', {
      value: () => ({
        left: 640,
        top: 0,
        right: 800,
        bottom: 400,
        width: 160,
        height: 400,
      }),
    });
    container.append(main, scale);
    const plot = measurePlotRectFromChartContainer(container, 800, 400);
    expect(plot.width).toBeGreaterThan(500);
    expect(plot.height).toBeGreaterThan(300);
  });

  it('visibleBarIndexForPixel subtracts bar_offset for unix times', () => {
    const baseSec = 1_700_000_000;
    const candles = Array.from({ length: 200 }, (_, index) => ({
      open_time: (baseSec + index * 3_600) * 1_000,
      open: 60_000,
      high: 61_000,
      low: 59_000,
      close: 60_500,
      volume: 1,
    }));
    const index = visibleBarIndexForPixel(
      baseSec + 50 * 3_600,
      candles,
      viewport,
    );
    expect(index).toBe(40);
  });
});
