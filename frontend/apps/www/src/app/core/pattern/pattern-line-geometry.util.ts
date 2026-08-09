// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import type { PatternBarViewport } from './pattern-chart-time.util';
import { resolvePatternBarIndex } from './pattern-chart-time.util';
import { resolveActionBarSpan } from './pattern-action-window.util';
import {
  classifyBoundaryLines,
  lineLabelHintsLower,
  lineLabelHintsUpper,
} from './pattern-boundary-lines.util';
import { patternExitStructurePrice } from './pattern-exit-point.util';
import type { PatternFamily } from './pattern-family.util';
import {
  resolveLastCandleAbsoluteIndex,
  resolveLastVisibleBarIndex,
} from './pattern-viewport-bars.util';
import type { VisionBarSpan } from './pattern-zone-geometry.util';

export interface PatternExitPoint {
  barIndex: number;
  price: number;
}

const SWING_SEARCH_RADIUS = 3;
const CHANNEL_EXTREMA_RADIUS = 2;
const MIN_CHANNEL_ANCHOR_SEPARATION = 4;

function lastVisibleBarIndex(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  return resolveLastVisibleBarIndex(candles, viewport);
}

function snapPriceAtBar(
  barIndex: number,
  visionPrice: number,
  candles: OhlcCandle[],
  label: string | undefined,
  visibleLow?: number,
  visibleHigh?: number,
): number {
  const candle = candles[barIndex];
  if (!candle) {
    return visionPrice;
  }
  const candleLow = candle.low;
  const candleHigh = candle.high;
  const inCandleBand =
    visionPrice >= candleLow * 0.98 && visionPrice <= candleHigh * 1.02;
  if (inCandleBand) {
    return visionPrice;
  }
  const inVisibleBand =
    visibleLow != null &&
    visibleHigh != null &&
    visionPrice >= visibleLow * 0.95 &&
    visionPrice <= visibleHigh * 1.05;
  if (inVisibleBand) {
    return visionPrice;
  }
  if (lineLabelHintsUpper(label)) {
    return candleHigh;
  }
  if (lineLabelHintsLower(label)) {
    return candleLow;
  }
  const mid = (candleHigh + candleLow) / 2;
  return Math.abs(visionPrice - candleHigh) <= Math.abs(visionPrice - candleLow)
    ? candleHigh
    : mid;
}

interface SwingSnapResult {
  barIndex: number;
  price: number;
  visibleTime: number;
}

function snapEndpointToSwing(
  visionTime: number,
  visionPrice: number,
  candles: OhlcCandle[],
  label: string | undefined,
  viewport?: PatternBarViewport,
): SwingSnapResult {
  const centerIndex = resolvePatternBarIndex(visionTime, candles, viewport);
  const offset = viewport?.barOffset ?? 0;
  const preferUpper = lineLabelHintsUpper(label);
  const preferLower = lineLabelHintsLower(label);
  let bestIndex = centerIndex;
  let bestPrice = snapPriceAtBar(centerIndex, visionPrice, candles, label);
  let bestScore = Number.NEGATIVE_INFINITY;

  for (
    let delta = -SWING_SEARCH_RADIUS;
    delta <= SWING_SEARCH_RADIUS;
    delta += 1
  ) {
    const index = centerIndex + delta;
    if (index < 0 || index >= candles.length) {
      continue;
    }
    const candle = candles[index];
    const candidatePrice = preferLower
      ? candle.low
      : preferUpper
        ? candle.high
        : Math.abs(visionPrice - candle.high) <=
            Math.abs(visionPrice - candle.low)
          ? candle.high
          : candle.low;
    const priceDelta = Math.abs(candidatePrice - visionPrice);
    const distancePenalty = Math.abs(delta) * 2;
    const score =
      (preferUpper ? candle.high : -candle.low) -
      priceDelta * 0.01 -
      distancePenalty;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = index;
      bestPrice = candidatePrice;
    }
  }

  return {
    barIndex: bestIndex,
    price: bestPrice,
    visibleTime: bestIndex - offset,
  };
}

/** Nudges vision trendline endpoints onto nearby candle swing highs/lows. */
export function refinePatternShapeLines(
  lines: PatternTrendlineOverlay[],
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): PatternTrendlineOverlay[] {
  if (candles.length === 0) {
    return lines;
  }
  return lines.map((line) => {
    const from = snapEndpointToSwing(
      line.fromTime,
      line.fromPrice,
      candles,
      line.label,
      viewport,
    );
    const to = snapEndpointToSwing(
      line.toTime,
      line.toPrice,
      candles,
      line.label,
      viewport,
    );
    return {
      ...line,
      fromTime: from.visibleTime,
      fromPrice: from.price,
      toTime: to.visibleTime,
      toPrice: to.price,
    };
  });
}

/** Adjusts vision trendline endpoints onto candle highs/lows when prices are off-scale. */
export function snapPatternShapeLines(
  lines: PatternTrendlineOverlay[],
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
  visibleLow?: number,
  visibleHigh?: number,
): PatternTrendlineOverlay[] {
  return lines.map((line) => {
    const fromIndex = resolvePatternBarIndex(line.fromTime, candles, viewport);
    const toIndex = resolvePatternBarIndex(line.toTime, candles, viewport);
    return {
      ...line,
      fromPrice: snapPriceAtBar(
        fromIndex,
        line.fromPrice,
        candles,
        line.label,
        visibleLow,
        visibleHigh,
      ),
      toPrice: snapPriceAtBar(
        toIndex,
        line.toPrice,
        candles,
        line.label,
        visibleLow,
        visibleHigh,
      ),
    };
  });
}

interface ChannelAnchor {
  barIndex: number;
  price: number;
}

function isLocalChannelExtremum(
  candles: OhlcCandle[],
  barIndex: number,
  preferHigh: boolean,
): boolean {
  const candle = candles[barIndex];
  if (!candle) {
    return false;
  }
  const value = preferHigh ? candle.high : candle.low;
  for (
    let delta = -CHANNEL_EXTREMA_RADIUS;
    delta <= CHANNEL_EXTREMA_RADIUS;
    delta += 1
  ) {
    if (delta === 0) {
      continue;
    }
    const neighbor = candles[barIndex + delta];
    if (!neighbor) {
      return false;
    }
    const neighborValue = preferHigh ? neighbor.high : neighbor.low;
    if (preferHigh ? neighborValue >= value : neighborValue <= value) {
      return false;
    }
  }
  return true;
}

function collectChannelExtrema(
  candles: OhlcCandle[],
  spanStart: number,
  spanEnd: number,
  preferHigh: boolean,
): ChannelAnchor[] {
  const anchors: ChannelAnchor[] = [];
  const start = Math.max(0, spanStart);
  const end = Math.min(candles.length - 1, spanEnd);
  for (let bar = start; bar <= end; bar += 1) {
    if (!isLocalChannelExtremum(candles, bar, preferHigh)) {
      continue;
    }
    const candle = candles[bar];
    anchors.push({
      barIndex: bar,
      price: preferHigh ? candle.high : candle.low,
    });
  }
  return anchors;
}

function pickChannelAnchorPair(
  extrema: ChannelAnchor[],
  spanStart: number,
  spanEnd: number,
  preferHigh: boolean,
): [ChannelAnchor, ChannelAnchor] | null {
  if (extrema.length < 2) {
    return null;
  }
  const width = Math.max(1, spanEnd - spanStart);
  const leftCutoff = spanStart + Math.floor(width * 0.35);
  const rightCutoff = spanEnd - Math.floor(width * 0.35);
  const maxRightBar = Math.max(spanStart, spanEnd - 2);
  const pickBest = (candidates: ChannelAnchor[]): ChannelAnchor =>
    preferHigh
      ? candidates.reduce((best, next) =>
          next.price >= best.price ? next : best,
        )
      : candidates.reduce((best, next) =>
          next.price <= best.price ? next : best,
        );

  const leftCandidates = extrema.filter(
    (anchor) => anchor.barIndex <= leftCutoff,
  );
  const rightCandidates = extrema.filter(
    (anchor) =>
      anchor.barIndex >= rightCutoff && anchor.barIndex <= maxRightBar,
  );
  let left = leftCandidates.length > 0 ? pickBest(leftCandidates) : extrema[0];
  let right =
    rightCandidates.length > 0
      ? pickBest(rightCandidates)
      : extrema[extrema.length - 1];

  if (right.barIndex - left.barIndex < MIN_CHANNEL_ANCHOR_SEPARATION) {
    for (let leftIndex = 0; leftIndex < extrema.length; leftIndex += 1) {
      for (
        let rightIndex = extrema.length - 1;
        rightIndex > leftIndex;
        rightIndex -= 1
      ) {
        if (
          extrema[rightIndex].barIndex - extrema[leftIndex].barIndex >=
          MIN_CHANNEL_ANCHOR_SEPARATION
        ) {
          left = extrema[leftIndex];
          right = extrema[rightIndex];
          return [left, right];
        }
      }
    }
    return null;
  }
  return left.barIndex <= right.barIndex ? [left, right] : [right, left];
}

function refitBoundaryLineToChannelSwings(
  line: PatternTrendlineOverlay,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
  forcedSpan?: VisionBarSpan,
): PatternTrendlineOverlay {
  const preferHigh = lineLabelHintsUpper(line.label);
  const preferLower = lineLabelHintsLower(line.label);
  if (!preferHigh && !preferLower) {
    return line;
  }
  const offset = viewport?.barOffset ?? 0;
  let spanStart: number;
  let spanEnd: number;
  if (forcedSpan) {
    spanStart = visionToAbsoluteBarIndex(forcedSpan.start, candles, viewport);
    spanEnd = visionToAbsoluteBarIndex(forcedSpan.end, candles, viewport);
  } else {
    const fromBar = resolvePatternBarIndex(line.fromTime, candles, viewport);
    const toBar = resolvePatternBarIndex(line.toTime, candles, viewport);
    spanStart = Math.min(fromBar, toBar);
    spanEnd = Math.max(fromBar, toBar);
  }
  const extrema = collectChannelExtrema(
    candles,
    spanStart,
    spanEnd,
    preferHigh,
  );
  const pair = pickChannelAnchorPair(extrema, spanStart, spanEnd, preferHigh);
  if (!pair) {
    if (forcedSpan) {
      const leftBar = visionToAbsoluteBarIndex(
        forcedSpan.start,
        candles,
        viewport,
      );
      const rightBar = visionToAbsoluteBarIndex(
        forcedSpan.end,
        candles,
        viewport,
      );
      const fromBar = resolvePatternBarIndex(line.fromTime, candles, viewport);
      const toBar = resolvePatternBarIndex(line.toTime, candles, viewport);
      const interp = (bar: number): number => {
        if (fromBar === toBar) {
          return line.fromPrice;
        }
        const ratio = (bar - fromBar) / (toBar - fromBar);
        return line.fromPrice + ratio * (line.toPrice - line.fromPrice);
      };
      return {
        ...line,
        fromTime: leftBar - offset,
        fromPrice: interp(leftBar),
        toTime: rightBar - offset,
        toPrice: interp(rightBar),
      };
    }
    return line;
  }
  const [left, right] = pair;
  return {
    ...line,
    fromTime: left.barIndex - offset,
    fromPrice: left.price,
    toTime: right.barIndex - offset,
    toPrice: right.price,
  };
}

function visionToAbsoluteBarIndex(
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

/** Re-anchors channel boundaries onto swing highs/lows inside the flag span. */
export function refitChannelBoundaryLines(
  lines: PatternTrendlineOverlay[],
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
  forcedVisionSpan?: VisionBarSpan,
): PatternTrendlineOverlay[] {
  if (candles.length === 0 || lines.length < 2) {
    return lines;
  }
  const { upper, lower } = classifyBoundaryLines(lines);
  if (upper.length === 0 || lower.length === 0) {
    return lines;
  }
  const refitLine = (line: PatternTrendlineOverlay): PatternTrendlineOverlay =>
    refitBoundaryLineToChannelSwings(line, candles, viewport, forcedVisionSpan);
  return lines.map((line) => {
    const isChannelLine =
      upper.some(
        (candidate) =>
          candidate.label === line.label &&
          candidate.fromTime === line.fromTime &&
          candidate.toTime === line.toTime,
      ) ||
      lower.some(
        (candidate) =>
          candidate.label === line.label &&
          candidate.fromTime === line.fromTime &&
          candidate.toTime === line.toTime,
      );
    return isChannelLine ? refitLine(line) : line;
  });
}

function interpolateLinePriceAtBar(
  line: PatternTrendlineOverlay,
  barIndex: number,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  const fromIndex = resolvePatternBarIndex(line.fromTime, candles, viewport);
  const toIndex = resolvePatternBarIndex(line.toTime, candles, viewport);
  if (fromIndex === toIndex) {
    return line.fromPrice;
  }
  const ratio = (barIndex - fromIndex) / (toIndex - fromIndex);
  return line.fromPrice + ratio * (line.toPrice - line.fromPrice);
}

function breakoutUsesUpperBoundary(
  bias: string | undefined,
  breakoutDirection: string | undefined,
): boolean {
  const direction = (breakoutDirection ?? '').toLowerCase();
  if (direction === 'up') {
    return true;
  }
  if (direction === 'down') {
    return false;
  }
  const normalizedBias = (bias ?? 'neutral').toLowerCase();
  return normalizedBias === 'bullish';
}

function closeCrossesBoundary(
  close: number,
  boundaryPrice: number,
  useUpper: boolean,
): boolean {
  if (useUpper) {
    return close > boundaryPrice;
  }
  return close < boundaryPrice;
}

function selectBreakoutBoundaryLine(
  lines: PatternTrendlineOverlay[],
  bias: string | undefined,
  breakoutDirection: string | undefined,
): PatternTrendlineOverlay {
  const useUpper = breakoutUsesUpperBoundary(bias, breakoutDirection);
  const { upper, lower } = classifyBoundaryLines(lines);
  if (useUpper && upper.length > 0) {
    return upper[0];
  }
  if (!useUpper && lower.length > 0) {
    return lower[0];
  }
  return lines[0];
}

function findBreakoutBar(
  lines: PatternTrendlineOverlay[],
  candles: OhlcCandle[],
  startBar: number,
  endBar: number,
  lastVisibleBar: number,
  bias: string | undefined,
  breakoutDirection: string | undefined,
  viewport?: PatternBarViewport,
): number {
  const useUpper = breakoutUsesUpperBoundary(bias, breakoutDirection);
  const boundaryLine = selectBreakoutBoundaryLine(
    lines,
    bias,
    breakoutDirection,
  );
  const action = resolveActionBarSpan(candles, viewport);
  const searchStart = Math.max(startBar, action.start);
  for (let bar = lastVisibleBar; bar >= searchStart; bar -= 1) {
    const candle = candles[bar];
    if (!candle) {
      continue;
    }
    const boundaryPrice = interpolateLinePriceAtBar(
      boundaryLine,
      bar,
      candles,
      viewport,
    );
    if (closeCrossesBoundary(candle.close, boundaryPrice, useUpper)) {
      return bar;
    }
  }
  return lastVisibleBar;
}

/** Extends sloped boundary lines to a target bar so they meet the exit point. */
export function extendTrendlinesToExitBar(
  lines: PatternTrendlineOverlay[],
  exitBar: number,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): PatternTrendlineOverlay[] {
  if (lines.length === 0) {
    return lines;
  }
  const offset = viewport?.barOffset ?? 0;
  return lines.map((line) => {
    const toBar = resolvePatternBarIndex(line.toTime, candles, viewport);
    if (exitBar <= toBar) {
      return line;
    }
    const exitPrice = interpolateLinePriceAtBar(
      line,
      exitBar,
      candles,
      viewport,
    );
    return {
      ...line,
      toTime: exitBar - offset,
      toPrice: exitPrice,
    };
  });
}

/** Resolves the single exit point on a boundary line at the right edge or first close cross. */
export function computeBoundaryExitPoint(
  lines: PatternTrendlineOverlay[],
  candles: OhlcCandle[],
  bias: string | undefined,
  startTime: number | undefined,
  endTime: number | undefined,
  viewport?: PatternBarViewport,
  breakoutDirection?: string,
): PatternExitPoint | null {
  if (lines.length === 0 || candles.length === 0) {
    return null;
  }
  const lastVisibleBar = lastVisibleBarIndex(candles, viewport);
  const endBar =
    endTime != null
      ? resolvePatternBarIndex(endTime, candles, viewport)
      : Math.max(
          ...lines.map((line) =>
            resolvePatternBarIndex(line.toTime, candles, viewport),
          ),
        );
  const startBar =
    startTime != null
      ? resolvePatternBarIndex(startTime, candles, viewport)
      : Math.min(
          ...lines.map((line) =>
            resolvePatternBarIndex(line.fromTime, candles, viewport),
          ),
        );
  const breakoutBar = findBreakoutBar(
    lines,
    candles,
    startBar,
    endBar,
    lastVisibleBar,
    bias,
    breakoutDirection,
    viewport,
  );
  const boundaryLine = selectBreakoutBoundaryLine(
    lines,
    bias,
    breakoutDirection,
  );
  return {
    barIndex: breakoutBar,
    price: interpolateLinePriceAtBar(
      boundaryLine,
      breakoutBar,
      candles,
      viewport,
    ),
  };
}

function usesStructureExitFamily(family: PatternFamily): boolean {
  return family === 'horizontal_reversal' || family === 'hs_family';
}

/** Forces exit bar to the last candle and recomputes boundary price at that bar. */
export function normalizeExitToLastCandle(
  exitPoint: PatternExitPoint | null,
  family: PatternFamily,
  lines: PatternTrendlineOverlay[],
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): PatternExitPoint | null {
  if (exitPoint == null || candles.length === 0) {
    return exitPoint;
  }
  const lastBar = resolveLastCandleAbsoluteIndex(candles, viewport);
  if (usesStructureExitFamily(family)) {
    const structurePrice = patternExitStructurePrice(pattern);
    if (structurePrice != null) {
      return { barIndex: lastBar, price: structurePrice };
    }
    return { ...exitPoint, barIndex: lastBar };
  }
  if (lines.length === 0) {
    return { ...exitPoint, barIndex: lastBar };
  }
  const boundaryLine = selectBreakoutBoundaryLine(
    lines,
    pattern.bias,
    pattern.breakout_direction,
  );
  return {
    barIndex: lastBar,
    price: interpolateLinePriceAtBar(boundaryLine, lastBar, candles, viewport),
  };
}
