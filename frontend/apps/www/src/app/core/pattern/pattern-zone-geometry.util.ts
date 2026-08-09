// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import {
  resolvePatternBarIndex,
  type PatternBarViewport,
} from './pattern-chart-time.util';
import { clampSpanToActionWindow } from './pattern-action-window.util';
import {
  resolveActionVisionBarSpan,
  resolveLastCandleVisionIndex,
} from './pattern-viewport-bars.util';
import {
  barPriceToPixel,
  type PixelPoint,
  type PlotRect,
} from './pattern-viewport-pixel.util';

const PLOT_MARGIN = 4;
const MAX_ZONE_PLOT_AREA_RATIO = 0.85;

export interface VisionBarSpan {
  start: number;
  end: number;
}

/** Resolves a vision bar index from pattern time when candles are unavailable. */
function resolveVisionBarIndex(
  time: number,
  viewport: PatternBarViewport,
): number {
  if (!Number.isFinite(time) || time >= 1e9) {
    return 0;
  }
  const maxVisible = Math.max(0, (viewport.barCount ?? 1) - 1);
  return Math.max(0, Math.min(maxVisible, Math.round(time)));
}

/** Resolves a vision bar span from pattern start/end times when present. */
export function resolvePatternBarSpan(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport: PatternBarViewport,
): VisionBarSpan | null {
  if (pattern.start_time == null || pattern.end_time == null) {
    return null;
  }
  if (pattern.start_time < 1e9 && pattern.end_time < 1e9) {
    const start = resolveVisionBarIndex(pattern.start_time, viewport);
    const end = resolveVisionBarIndex(pattern.end_time, viewport);
    return { start: Math.min(start, end), end: Math.max(start, end) };
  }
  if (candles.length === 0) {
    return null;
  }
  const start = resolvePatternBarIndex(pattern.start_time, candles, viewport);
  const end = resolvePatternBarIndex(pattern.end_time, candles, viewport);
  return { start: Math.min(start, end), end: Math.max(start, end) };
}

/** Returns the overlapping bar span of two ranges, or null when disjoint. */
export function intersectBarSpans(
  a: VisionBarSpan,
  b: VisionBarSpan,
): VisionBarSpan | null {
  const start = Math.max(a.start, b.start);
  const end = Math.min(a.end, b.end);
  if (start > end) {
    return null;
  }
  return { start, end };
}

/** Vision bar span covered by a trendline segment. */
export function lineVisionBarSpan(
  line: PatternTrendlineOverlay,
): VisionBarSpan {
  return {
    start: Math.min(line.fromTime, line.toTime),
    end: Math.max(line.fromTime, line.toTime),
  };
}

/** Interpolates price on a trendline at a vision bar index. */
export function priceOnBoundaryLine(
  line: PatternTrendlineOverlay,
  barIndex: number,
): number | null {
  const fromBar = line.fromTime;
  const toBar = line.toTime;
  const fromPrice = line.fromPrice;
  const toPrice = line.toPrice;
  if (
    !Number.isFinite(fromBar) ||
    !Number.isFinite(toBar) ||
    !Number.isFinite(fromPrice) ||
    !Number.isFinite(toPrice)
  ) {
    return null;
  }
  const minBar = Math.min(fromBar, toBar);
  const maxBar = Math.max(fromBar, toBar);
  const clampedBar = Math.max(minBar, Math.min(maxBar, barIndex));
  const span = toBar - fromBar;
  if (Math.abs(span) < 1e-9) {
    return fromPrice;
  }
  const t = (clampedBar - fromBar) / span;
  return fromPrice + t * (toPrice - fromPrice);
}

/** Builds a closed channel polygon by sampling upper and lower boundaries. */
export function buildChannelZonePoints(
  upperLine: PatternTrendlineOverlay,
  lowerLine: PatternTrendlineOverlay,
  barStart: number,
  barEnd: number,
  viewport: ChartViewport,
  plotRect: PlotRect,
): PixelPoint[] {
  if (barStart > barEnd) {
    return [];
  }
  const barCount = barEnd - barStart + 1;
  const steps = Math.max(2, Math.min(16, barCount));
  const upperPoints: PixelPoint[] = [];
  const lowerPoints: PixelPoint[] = [];
  for (let step = 0; step < steps; step += 1) {
    const bar =
      steps === 1
        ? barStart
        : Math.round(barStart + ((barEnd - barStart) * step) / (steps - 1));
    const upperPrice = priceOnBoundaryLine(upperLine, bar);
    const lowerPrice = priceOnBoundaryLine(lowerLine, bar);
    if (upperPrice == null || lowerPrice == null) {
      continue;
    }
    upperPoints.push(barPriceToPixel(bar, upperPrice, viewport, plotRect));
    lowerPoints.push(barPriceToPixel(bar, lowerPrice, viewport, plotRect));
  }
  if (upperPoints.length < 2 || lowerPoints.length < 2) {
    return [];
  }
  return [...upperPoints, ...lowerPoints.reverse()];
}

/** Resolves channel fill span from pattern times and boundary line ranges. */
export function resolveChannelBarSpan(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport: PatternBarViewport,
  upperLine: PatternTrendlineOverlay,
  lowerLine: PatternTrendlineOverlay,
): VisionBarSpan | null {
  const upperSpan = lineVisionBarSpan(upperLine);
  const lowerSpan = lineVisionBarSpan(lowerLine);
  const lineSpan = intersectBarSpans(upperSpan, lowerSpan) ?? {
    start: Math.min(upperSpan.start, lowerSpan.start),
    end: Math.max(upperSpan.end, lowerSpan.end),
  };
  const patternSpan = resolvePatternBarSpan(pattern, candles, viewport);
  if (patternSpan) {
    let recentSpan = patternSpan;
    if (candles.length > 0) {
      const actionVision = resolveActionVisionBarSpan(candles, viewport);
      recentSpan = clampSpanToActionWindow(patternSpan, actionVision);
      const intersected = intersectBarSpans(lineSpan, recentSpan) ?? recentSpan;
      const lastCandleVision = resolveLastCandleVisionIndex(candles, viewport);
      return {
        start: intersected.start,
        end: Math.min(
          lastCandleVision,
          Math.max(intersected.end, lineSpan.end),
        ),
      };
    }
    return intersectBarSpans(lineSpan, recentSpan) ?? recentSpan;
  }
  if (candles.length > 0) {
    const actionVision = resolveActionVisionBarSpan(candles, viewport);
    const lastCandleVision = resolveLastCandleVisionIndex(candles, viewport);
    return {
      start: lineSpan.start,
      end: Math.min(lastCandleVision, Math.max(lineSpan.end, actionVision.end)),
    };
  }
  return lineSpan;
}

/** Returns true when the middle swing is the head extreme for H&S family. */
export function isHsHeadExtreme(
  leftPrice: number,
  headPrice: number,
  rightPrice: number,
  inverse: boolean,
): boolean {
  if (inverse) {
    return headPrice <= leftPrice && headPrice <= rightPrice;
  }
  return headPrice >= leftPrice && headPrice >= rightPrice;
}

export interface HsSwingAnchor {
  barIndex: number;
  price: number;
  label?: string;
}

function hsRoleMatch(label: string | undefined, role: string): boolean {
  const normalized = (label ?? '').toLowerCase();
  if (role === 'head') {
    return normalized.includes('head') && !normalized.includes('shoulder');
  }
  if (role === 'left_shoulder') {
    return normalized.includes('left') && normalized.includes('shoulder');
  }
  return normalized.includes('right') && normalized.includes('shoulder');
}

/** Resolves left/head/right swings by label role, falling back to bar order. */
export function resolveHsSwingsByRole(
  swings: HsSwingAnchor[],
): [HsSwingAnchor, HsSwingAnchor, HsSwingAnchor] | null {
  if (swings.length < 3) {
    return null;
  }
  const byRole = (role: string) =>
    swings.find((swing) => hsRoleMatch(swing.label, role));
  const left = byRole('left_shoulder');
  const head = byRole('head');
  const right = byRole('right_shoulder');
  if (left && head && right) {
    return [left, head, right];
  }
  const sorted = [...swings].sort((a, b) => a.barIndex - b.barIndex);
  return [sorted[0], sorted[1], sorted[2]];
}

/** Builds three neckline-anchored H&S zone triangles (left, head, right). */
export function buildHsNecklineZoneTriangles(
  left: HsSwingAnchor,
  head: HsSwingAnchor,
  right: HsSwingAnchor,
  necklinePrice: number,
  toSwingPixel: (barIndex: number, price: number) => PixelPoint,
  toNeckPixel: (barIndex: number) => PixelPoint,
): PixelPoint[][] {
  const leftMidBar = Math.round((left.barIndex + head.barIndex) / 2);
  const rightMidBar = Math.round((head.barIndex + right.barIndex) / 2);
  return [
    [
      toNeckPixel(left.barIndex),
      toSwingPixel(left.barIndex, left.price),
      toNeckPixel(leftMidBar),
    ],
    [
      toNeckPixel(leftMidBar),
      toSwingPixel(head.barIndex, head.price),
      toNeckPixel(rightMidBar),
    ],
    [
      toNeckPixel(rightMidBar),
      toSwingPixel(right.barIndex, right.price),
      toNeckPixel(right.barIndex),
    ],
  ];
}

function polygonArea(points: PixelPoint[]): number {
  if (points.length < 3) {
    return 0;
  }
  let sum = 0;
  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    const next = points[(i + 1) % points.length];
    sum += current.x * next.y - next.x * current.y;
  }
  return Math.abs(sum) / 2;
}

function segmentsIntersect(
  a1: PixelPoint,
  a2: PixelPoint,
  b1: PixelPoint,
  b2: PixelPoint,
): boolean {
  const cross = (p: PixelPoint, q: PixelPoint, r: PixelPoint): number =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p: PixelPoint, q: PixelPoint, r: PixelPoint): boolean =>
    Math.min(p.x, r.x) <= q.x &&
    q.x <= Math.max(p.x, r.x) &&
    Math.min(p.y, r.y) <= q.y &&
    q.y <= Math.max(p.y, r.y);
  const d1 = cross(a1, a2, b1);
  const d2 = cross(a1, a2, b2);
  const d3 = cross(b1, b2, a1);
  const d4 = cross(b1, b2, a2);
  if (
    ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
    ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
  ) {
    return true;
  }
  if (d1 === 0 && onSegment(a1, b1, a2)) return true;
  if (d2 === 0 && onSegment(a1, b2, a2)) return true;
  if (d3 === 0 && onSegment(b1, a1, b2)) return true;
  if (d4 === 0 && onSegment(b1, a2, b2)) return true;
  return false;
}

function isSelfIntersecting(points: PixelPoint[]): boolean {
  const n = points.length;
  if (n < 4) {
    return false;
  }
  for (let i = 0; i < n; i += 1) {
    const a1 = points[i];
    const a2 = points[(i + 1) % n];
    for (let j = i + 2; j < n; j += 1) {
      if (i === 0 && j === n - 1) {
        continue;
      }
      const b1 = points[j];
      const b2 = points[(j + 1) % n];
      if (segmentsIntersect(a1, a2, b1, b2)) {
        return true;
      }
    }
  }
  return false;
}

function pointInsidePlot(
  point: PixelPoint,
  plotRect: PlotRect,
  margin: number,
): boolean {
  return (
    point.x >= plotRect.x - margin &&
    point.x <= plotRect.x + plotRect.width + margin &&
    point.y >= plotRect.y - margin &&
    point.y <= plotRect.y + plotRect.height + margin
  );
}

/** Returns true when a zone polygon is safe to render inside the plot. */
export function isValidZonePolygon(
  points: PixelPoint[],
  plotRect: PlotRect,
): boolean {
  if (points.length < 3) {
    return false;
  }
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) {
      return false;
    }
    if (!pointInsidePlot(point, plotRect, PLOT_MARGIN)) {
      return false;
    }
  }
  const area = polygonArea(points);
  if (area <= 1) {
    return false;
  }
  const plotArea = plotRect.width * plotRect.height;
  if (plotArea > 0 && area / plotArea > MAX_ZONE_PLOT_AREA_RATIO) {
    return false;
  }
  if (isSelfIntersecting(points)) {
    return false;
  }
  return true;
}
