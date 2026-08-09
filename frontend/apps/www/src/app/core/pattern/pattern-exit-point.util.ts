// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternBarViewport } from './pattern-chart-time.util';
import { resolvePatternBarIndex } from './pattern-chart-time.util';
import { resolveActionBarSpan } from './pattern-action-window.util';
import type { PatternExitPoint } from './pattern-line-geometry.util';
import { resolveLastVisibleBarIndex } from './pattern-viewport-bars.util';

/** Returns true when a reversal swing sits on the correct side of the structure level. */
export function reversalSwingRespectsStructure(
  swingPrice: number,
  structureLevel: number,
  bearishTop: boolean,
): boolean {
  if (!Number.isFinite(swingPrice) || !Number.isFinite(structureLevel)) {
    return true;
  }
  const tolerance = Math.max(1, Math.abs(structureLevel) * 0.004);
  return bearishTop
    ? swingPrice >= structureLevel - tolerance
    : swingPrice <= structureLevel + tolerance;
}

/** Minimum bar gap between reversal swings as a fraction of the search span. */
export const REVERSAL_MIN_SWING_SPAN_FRAC = 0.1;

/** Returns true when a pattern line is effectively horizontal at one price. */
export function isHorizontalPatternLine(line: {
  fromPrice?: number;
  toPrice?: number;
}): boolean {
  const from = line.fromPrice;
  const to = line.toPrice;
  if (
    from == null ||
    to == null ||
    !Number.isFinite(from) ||
    !Number.isFinite(to)
  ) {
    return false;
  }
  const base = Math.max(Math.abs(from), Math.abs(to), 1);
  return Math.abs(from - to) / base <= 0.001;
}

/** Resolves a horizontal level price from pattern.levels and horizontal pattern.lines. */
export function findPatternLevelByNeedles(
  pattern: DetectedPattern,
  needles: string[],
): number | null {
  for (const entry of pattern.levels ?? []) {
    const label = (entry.label ?? '').toLowerCase();
    if (
      needles.some((needle) => label.includes(needle)) &&
      Number.isFinite(entry.price)
    ) {
      return entry.price;
    }
  }
  for (const line of pattern.lines ?? []) {
    const label = (line.label ?? '').toLowerCase();
    if (!needles.some((needle) => label.includes(needle))) {
      continue;
    }
    if (!isHorizontalPatternLine(line)) {
      continue;
    }
    const from = line.fromPrice;
    const to = line.toPrice;
    if (
      from == null ||
      to == null ||
      !Number.isFinite(from) ||
      !Number.isFinite(to)
    ) {
      continue;
    }
    return (from + to) / 2;
  }
  return null;
}

/** Returns the horizontal floor for reversal zone polygons (neckline / support). */
export function patternZoneFloorPrice(pattern: DetectedPattern): number | null {
  const id = (pattern.id ?? '').toLowerCase();
  const bearishTop = id.includes('top');
  return bearishTop
    ? (findPatternLevelByNeedles(pattern, ['neckline']) ??
        findPatternLevelByNeedles(pattern, ['support']) ??
        findPatternLevelByNeedles(pattern, ['resistance']))
    : (findPatternLevelByNeedles(pattern, ['neckline']) ??
        findPatternLevelByNeedles(pattern, ['resistance']) ??
        findPatternLevelByNeedles(pattern, ['support']));
}

/** Returns the horizontal level used for the exit point (breakout trigger). */
export function patternExitStructurePrice(
  pattern: DetectedPattern,
): number | null {
  const id = (pattern.id ?? '').toLowerCase();
  const bearishTop = id.includes('top');
  const bearishBottom = id.includes('bottom');
  if (bearishTop) {
    return (
      findPatternLevelByNeedles(pattern, ['neckline']) ??
      findPatternLevelByNeedles(pattern, ['support']) ??
      findPatternLevelByNeedles(pattern, ['resistance'])
    );
  }
  if (bearishBottom) {
    return (
      findPatternLevelByNeedles(pattern, ['neckline']) ??
      findPatternLevelByNeedles(pattern, ['resistance'])
    );
  }
  return (
    findPatternLevelByNeedles(pattern, ['neckline']) ??
    findPatternLevelByNeedles(pattern, ['support']) ??
    findPatternLevelByNeedles(pattern, ['resistance'])
  );
}

/** Returns the horizontal structure level used for reversal zones and exit points. */
export function patternStructureLevelPrice(
  pattern: DetectedPattern,
): number | null {
  return patternExitStructurePrice(pattern);
}

/** Reversal neckline price. */
export function reversalNecklinePrice(pattern: DetectedPattern): number | null {
  return patternStructureLevelPrice(pattern);
}

function lastVisibleBarIndex(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  return resolveLastVisibleBarIndex(candles, viewport);
}

function exitUsesDownMove(
  bearish: boolean,
  breakoutDirection: string | undefined,
): boolean {
  const direction = (breakoutDirection ?? '').toLowerCase();
  if (direction === 'down') {
    return true;
  }
  if (direction === 'up') {
    return false;
  }
  return bearish;
}

/** Finds the center swing between two reversal anchors (trough for tops, crest for bottoms). */
export function findReversalCenterSwing(
  candles: OhlcCandle[],
  leftBar: number,
  rightBar: number,
  bearish: boolean,
): { barIndex: number; price: number } | null {
  const start = Math.min(leftBar, rightBar);
  const end = Math.max(leftBar, rightBar);
  if (end <= start) {
    return null;
  }
  let bestBar = start;
  let bestPrice = bearish ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
  for (let bar = start; bar <= end; bar += 1) {
    const candle = candles[bar];
    if (!candle) {
      continue;
    }
    const value = bearish ? candle.low : candle.high;
    if (bearish ? value < bestPrice : value > bestPrice) {
      bestPrice = value;
      bestBar = bar;
    }
  }
  if (!Number.isFinite(bestPrice)) {
    return null;
  }
  return { barIndex: bestBar, price: bestPrice };
}

/** Computes right edge exit point. */
export function computeRightEdgeExitPoint(
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): PatternExitPoint | null {
  if (candles.length === 0) {
    return null;
  }
  const lastBar = lastVisibleBarIndex(candles, viewport);
  const candle = candles[lastBar];
  if (!candle || !Number.isFinite(candle.close)) {
    return null;
  }
  return { barIndex: lastBar, price: candle.close };
}

/**
 * Exit point where price leaves the pattern: bar of structure cross, price on structure.
 * The dot sits on the neckline — not on target, not on close.
 */
export function computeReversalExitPoint(
  neckline: number,
  candles: OhlcCandle[],
  bearish: boolean,
  patternEndTime: number | undefined,
  viewport?: PatternBarViewport,
  breakoutDirection?: string,
): PatternExitPoint | null {
  if (!Number.isFinite(neckline) || candles.length === 0) {
    return null;
  }
  const lastBar = lastVisibleBarIndex(candles, viewport);
  const action = resolveActionBarSpan(candles, viewport);
  const endBar =
    patternEndTime != null
      ? resolvePatternBarIndex(patternEndTime, candles, viewport)
      : action.end;
  const searchStart = Math.max(action.start, Math.min(endBar, lastBar));
  const useDown = exitUsesDownMove(bearish, breakoutDirection);

  for (let bar = lastBar; bar >= searchStart; bar -= 1) {
    const candle = candles[bar];
    if (!candle) {
      continue;
    }
    if (useDown && candle.close < neckline) {
      return { barIndex: bar, price: neckline };
    }
    if (!useDown && candle.close > neckline) {
      return { barIndex: bar, price: neckline };
    }
  }

  return { barIndex: lastBar, price: neckline };
}
