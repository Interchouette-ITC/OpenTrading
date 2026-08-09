// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import {
  buildChannelZonePoints,
  buildHsNecklineZoneTriangles,
  intersectBarSpans,
  isHsHeadExtreme,
  isValidZonePolygon,
  priceOnBoundaryLine,
  resolveChannelBarSpan,
  resolvePatternBarSpan,
} from './pattern-zone-geometry.util';
import { defaultPlotRect } from './pattern-viewport-pixel.util';

describe('pattern-zone-geometry.util', () => {
  const viewport = {
    bar_offset: 0,
    bar_count: 100,
    price_low: 50_000,
    price_high: 70_000,
  };
  const plotRect = defaultPlotRect(800, 400);

  it('interpolates boundary line price at a bar index', () => {
    const line: PatternTrendlineOverlay = {
      fromTime: 10,
      fromPrice: 60_000,
      toTime: 90,
      toPrice: 58_000,
    };
    expect(priceOnBoundaryLine(line, 10)).toBe(60_000);
    expect(priceOnBoundaryLine(line, 50)).toBe(59_000);
    expect(priceOnBoundaryLine(line, 90)).toBe(58_000);
  });

  it('builds channel polygon with upper then lower points', () => {
    const upper: PatternTrendlineOverlay = {
      fromTime: 10,
      fromPrice: 68_000,
      toTime: 90,
      toPrice: 62_000,
    };
    const lower: PatternTrendlineOverlay = {
      fromTime: 10,
      fromPrice: 60_000,
      toTime: 90,
      toPrice: 58_000,
    };
    const points = buildChannelZonePoints(
      upper,
      lower,
      10,
      90,
      viewport,
      plotRect,
    );
    expect(points.length).toBeGreaterThanOrEqual(4);
    expect(isValidZonePolygon(points, plotRect)).toBe(true);
  });

  it('builds three neckline-anchored H&S zone triangles', () => {
    const zones = buildHsNecklineZoneTriangles(
      { barIndex: 20, price: 58_000 },
      { barIndex: 40, price: 55_000 },
      { barIndex: 60, price: 57_500 },
      60_000,
      (bar, price) => ({ x: bar, y: price }),
      (bar) => ({ x: bar, y: 60_000 }),
    );
    expect(zones).toHaveLength(3);
    expect(zones.every((zone) => zone.length === 3)).toBe(true);
  });

  it('validates head extreme for inverse and regular H&S', () => {
    expect(isHsHeadExtreme(58_000, 55_000, 57_500, true)).toBe(true);
    expect(isHsHeadExtreme(58_000, 58_000, 57_000, true)).toBe(false);
    expect(isHsHeadExtreme(62_000, 65_000, 63_000, false)).toBe(true);
    expect(isHsHeadExtreme(62_000, 63_000, 64_000, false)).toBe(false);
  });

  it('rejects degenerate and oversized polygons', () => {
    expect(isValidZonePolygon([], plotRect)).toBe(false);
    expect(
      isValidZonePolygon(
        [
          { x: plotRect.x + 20, y: plotRect.y + 20 },
          { x: plotRect.x + 120, y: plotRect.y + 20 },
          { x: plotRect.x + 20, y: plotRect.y + 120 },
        ],
        plotRect,
      ),
    ).toBe(true);
    expect(
      isValidZonePolygon(
        [
          { x: plotRect.x, y: plotRect.y },
          { x: plotRect.x + plotRect.width, y: plotRect.y },
          {
            x: plotRect.x + plotRect.width,
            y: plotRect.y + plotRect.height,
          },
          { x: plotRect.x, y: plotRect.y + plotRect.height },
        ],
        plotRect,
      ),
    ).toBe(false);
  });

  it('validates descending triangle channel polygon', () => {
    const triViewport = {
      bar_offset: 0,
      bar_count: 100,
      price_low: 40_000,
      price_high: 75_000,
    };
    const upper = {
      fromTime: 10,
      fromPrice: 68_000,
      toTime: 90,
      toPrice: 62_000,
      label: 'upper',
    };
    const lower = {
      fromTime: 10,
      fromPrice: 60_000,
      toTime: 90,
      toPrice: 58_000,
      label: 'lower',
    };
    const points = buildChannelZonePoints(
      upper,
      lower,
      10,
      90,
      triViewport,
      plotRect,
    );
    expect(points.length).toBeGreaterThanOrEqual(4);
    expect(isValidZonePolygon(points, plotRect)).toBe(true);
  });

  it('resolves pattern and channel bar spans', () => {
    const pattern: DetectedPattern = {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      start_time: 15,
      end_time: 75,
    };
    expect(
      resolvePatternBarSpan(pattern, [], { barOffset: 0, barCount: 100 }),
    ).toEqual({ start: 15, end: 75 });
    expect(
      intersectBarSpans({ start: 10, end: 50 }, { start: 40, end: 80 }),
    ).toEqual({ start: 40, end: 50 });
    const upper: PatternTrendlineOverlay = {
      fromTime: 20,
      fromPrice: 68_000,
      toTime: 80,
      toPrice: 62_000,
    };
    const lower: PatternTrendlineOverlay = {
      fromTime: 25,
      fromPrice: 60_000,
      toTime: 85,
      toPrice: 58_000,
    };
    expect(
      resolveChannelBarSpan(
        pattern,
        [],
        { barOffset: 0, barCount: 100 },
        upper,
        lower,
      ),
    ).toEqual({ start: 25, end: 75 });
  });
});
