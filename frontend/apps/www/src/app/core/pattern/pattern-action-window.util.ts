// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { PatternBarViewport } from './pattern-chart-time.util';
import type { VisionBarSpan } from './pattern-zone-geometry.util';

/** Earliest bar fraction (within the visible window) for live pattern recognition. */
export const PATTERN_ACTION_START_FRAC = 0.4;

/** Latest bar fraction for pattern end anchoring (right edge / last candle). */
export const PATTERN_ACTION_END_FRAC = 1;

/** Minimum end bar fraction; patterns ending before this are treated as historical. */
export const PATTERN_ACTION_MIN_END_FRAC = 0.75;

export interface VisibleBarBounds {
  start: number;
  end: number;
  barCount: number;
}

/** Returns absolute candle indices for the visible chart window. */
export function resolveVisibleBarBounds(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): VisibleBarBounds {
  const offset = viewport?.barOffset ?? 0;
  const count = viewport?.barCount ?? candles.length;
  const end =
    viewport?.lastCandleIndex != null
      ? Math.min(candles.length - 1, offset + viewport.lastCandleIndex)
      : Math.min(candles.length - 1, offset + Math.max(0, count - 1));
  const start = Math.min(offset, end);
  return { start, end, barCount: Math.max(1, end - start + 1) };
}

/** Bar span where actionable patterns may form (right-side / current setup). */
export function resolveActionBarSpan(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): VisionBarSpan {
  const visible = resolveVisibleBarBounds(candles, viewport);
  const width = visible.end - visible.start;
  const actionStart =
    visible.start + Math.floor(width * PATTERN_ACTION_START_FRAC);
  return {
    start: Math.min(actionStart, visible.end),
    end: visible.end,
  };
}

/** Intersects a bar span with the action window; returns null when disjoint. */
export function intersectBarSpanWithAction(
  span: VisionBarSpan,
  action: VisionBarSpan,
): VisionBarSpan | null {
  const start = Math.max(span.start, action.start);
  const end = Math.min(span.end, action.end);
  if (start > end) {
    return null;
  }
  return { start, end };
}

/** Returns true when a bar index lies inside the action window. */
export function isBarInActionWindow(
  barIndex: number,
  action: VisionBarSpan,
): boolean {
  return barIndex >= action.start && barIndex <= action.end;
}

/** Clamps a span to the action window, falling back to the full action window. */
export function clampSpanToActionWindow(
  span: VisionBarSpan,
  action: VisionBarSpan,
): VisionBarSpan {
  const intersected = intersectBarSpanWithAction(span, action);
  if (intersected && intersected.end - intersected.start >= 3) {
    return intersected;
  }
  return action;
}
