// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { formatPrice, formatPriceDisplay } from '../../shell/number-format.util';

/**
 * Segments for rendering a price with character-level coloring: unchanged
 * digits stay white, changed digits get an up/down class.
 */
export interface PriceSegment {
  text: string;
  /** When true, apply direction class (up = green, down = red). */
  changed: boolean;
  /** Only set when changed is true. */
  direction?: 'up' | 'down';
}

/** Direction for coloring (from change vs reference). */
export type PriceDirection = 'up' | 'down' | 'neutral';

/**
 * Direction for segment coloring: current vs previous when different,
 * otherwise from trend (e.g. changeMidnight). Use when building segments.
 */
export function computePriceDirection(
  current: number,
  previous: number | undefined,
  trendValue?: number | null,
): PriceDirection {
  if (previous != null && Number.isFinite(previous)) {
    if (current !== previous) return current > previous ? 'up' : 'down';
    if (trendValue != null && Number.isFinite(trendValue)) {
      if (trendValue === 0) return 'neutral';
      return trendValue > 0 ? 'up' : 'down';
    }
  }
  return 'neutral';
}

/**
 * Finds the first index from the left where the two strings differ.
 * Returns a.length if they are equal (so "rest" is empty).
 */
function firstChangeIndex(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) {
    if (a[i] !== b[i]) return i;
  }
  return a.length <= b.length ? a.length : len;
}

/**
 * Returns segments: unchanged prefix (white), then from first differing digit
 * to the end (green or red by direction). Uses API display string when provided.
 */
export function getPriceSegments(
  currentPrice: number,
  previousPrice: number | undefined,
  direction: PriceDirection,
  currentDisplay?: string,
): PriceSegment[] {
  const a =
    currentDisplay != null
      ? formatPriceDisplay(currentDisplay)
      : formatPrice(currentPrice);
  if (a === '') return [{ text: '—', changed: false }];

  const hasPrevious = previousPrice != null && Number.isFinite(previousPrice);
  if (!hasPrevious) {
    return [{ text: a, changed: false }];
  }
  if (currentPrice === previousPrice) {
    return [{ text: a, changed: false }];
  }

  const b = formatPrice(previousPrice);
  const dir = direction === 'neutral' ? undefined : direction;

  const i = firstChangeIndex(a, b);
  if (i >= a.length) {
    return [{ text: a, changed: false }];
  }
  const prefix = a.slice(0, i);
  const rest = a.slice(i);
  const segments: PriceSegment[] = [];
  if (prefix.length > 0) {
    segments.push({ text: prefix, changed: false });
  }
  segments.push({
    text: rest,
    changed: dir !== undefined,
    direction: dir,
  });
  return segments;
}
