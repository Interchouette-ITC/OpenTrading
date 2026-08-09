// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import type { PatternBarViewport } from './pattern-chart-time.util';
import {
  resolveActionBarSpan,
  resolveVisibleBarBounds,
} from './pattern-action-window.util';
import type { VisionBarSpan } from './pattern-zone-geometry.util';

/** Vision index of the last candle with OHLC data in the visible window. */
export function resolveLastCandleVisionIndex(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  if (candles.length === 0) {
    return Math.max(0, (viewport?.barCount ?? 1) - 1);
  }
  if (viewport?.lastCandleIndex != null) {
    return Math.max(0, viewport.lastCandleIndex);
  }
  const offset = viewport?.barOffset ?? 0;
  return Math.max(0, candles.length - 1 - offset);
}

/** Absolute candle index of the last bar with OHLC data in the visible window. */
export function resolveLastCandleAbsoluteIndex(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  const visible = resolveVisibleBarBounds(candles, viewport);
  return visible.end;
}

/** Absolute index of the last visible OHLC bar (alias for exit/breakout anchoring). */
export function resolveLastVisibleBarIndex(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  return resolveLastCandleAbsoluteIndex(candles, viewport);
}

/** Maps an absolute candle index to a vision bar index. */
export function absoluteToVisionBarIndex(
  absoluteBar: number,
  viewport?: PatternBarViewport,
): number {
  const offset = viewport?.barOffset ?? 0;
  return Math.max(0, absoluteBar - offset);
}

/** Maps a vision bar index to an absolute candle index (clamped to data). */
export function visionToAbsoluteBarIndex(
  visionBar: number,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  const offset = viewport?.barOffset ?? 0;
  const absolute = offset + Math.round(visionBar);
  if (candles.length === 0) {
    return Math.max(0, absolute);
  }
  return Math.max(0, Math.min(candles.length - 1, absolute));
}

/** Action window as vision bar indices (matches line fromTime/toTime). */
export function resolveActionVisionBarSpan(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): VisionBarSpan {
  const action = resolveActionBarSpan(candles, viewport);
  const offset = viewport?.barOffset ?? 0;
  return {
    start: Math.max(0, action.start - offset),
    end: Math.max(0, action.end - offset),
  };
}

/** True when trendline endpoints sit mostly in future whitespace past real candles. */
export function channelLinesNeedCandleAnchor(
  lines: PatternTrendlineOverlay[],
  lastCandleVision: number,
  actionVision: VisionBarSpan,
): boolean {
  if (lines.length === 0) {
    return false;
  }
  const coords = lines.flatMap((line) => [line.fromTime, line.toTime]);
  const minVision = Math.min(...coords);
  const maxVision = Math.max(...coords);
  if (minVision > lastCandleVision) {
    return true;
  }
  if (maxVision < actionVision.start) {
    return true;
  }
  const overlapStart = Math.max(minVision, actionVision.start);
  const overlapEnd = Math.min(maxVision, lastCandleVision);
  return overlapEnd - overlapStart < 3;
}

/** Clamps vision endpoints to the last candle and preserves slope. */
export function clampTrendlineVisionEndpoints(
  line: PatternTrendlineOverlay,
  lastCandleVision: number,
): PatternTrendlineOverlay {
  let fromTime = line.fromTime;
  let toTime = line.toTime;
  let fromPrice = line.fromPrice;
  let toPrice = line.toPrice;
  const maxVision = Math.max(fromTime, toTime);
  if (maxVision <= lastCandleVision) {
    return line;
  }
  if (fromTime === toTime) {
    return {
      ...line,
      fromTime: Math.min(fromTime, lastCandleVision),
      toTime: Math.min(toTime, lastCandleVision),
    };
  }
  const span = toTime - fromTime;
  if (toTime > lastCandleVision) {
    const ratio = (lastCandleVision - fromTime) / span;
    toTime = lastCandleVision;
    toPrice = fromPrice + ratio * (toPrice - fromPrice);
  }
  if (fromTime > lastCandleVision) {
    const ratio = (lastCandleVision - toTime) / (fromTime - toTime);
    fromTime = lastCandleVision;
    fromPrice = toPrice + ratio * (fromPrice - toPrice);
  }
  return { ...line, fromTime, toTime, fromPrice, toPrice };
}
