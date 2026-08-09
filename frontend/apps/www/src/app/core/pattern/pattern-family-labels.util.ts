// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import { patternPriceMatchesReference } from './pattern-level-overlay.util';
import { priceOnBoundaryLine } from './pattern-zone-geometry.util';

/** Drops point markers and horizontal level duplicates from boundary trendlines. */
export function filterDrawableBoundaryTrendlines(
  lines: PatternTrendlineOverlay[],
  levelPrices: number[],
): PatternTrendlineOverlay[] {
  return lines.filter((line) => {
    if (line.fromTime === line.toTime) {
      return false;
    }
    const priceSpan = Math.max(
      Math.abs(line.fromPrice),
      Math.abs(line.toPrice),
      1,
    );
    const relativeDelta = Math.abs(line.fromPrice - line.toPrice) / priceSpan;
    if (relativeDelta < 0.0005) {
      const avgPrice = (line.fromPrice + line.toPrice) / 2;
      return !patternPriceMatchesReference(avgPrice, levelPrices);
    }
    return true;
  });
}

/** Returns true when upper stays above lower across the shared bar span. */
export function isValidChannelPair(
  upper: PatternTrendlineOverlay,
  lower: PatternTrendlineOverlay,
  barStart: number,
  barEnd: number,
): boolean {
  if (barStart > barEnd) {
    return false;
  }
  const midBar = Math.round((barStart + barEnd) / 2);
  const upperMid = priceOnBoundaryLine(upper, midBar);
  const lowerMid = priceOnBoundaryLine(lower, midBar);
  if (upperMid == null || lowerMid == null) {
    return false;
  }
  return upperMid > lowerMid;
}

/** Drops point markers and neckline/level duplicates from reversal trendlines. */
export function filterDrawableReversalTrendlines(
  lines: PatternTrendlineOverlay[],
  levelPrices: number[],
): PatternTrendlineOverlay[] {
  return lines.filter((line) => {
    if (line.fromTime === line.toTime) {
      return false;
    }
    const label = (line.label ?? '').toLowerCase();
    if (label.includes('neckline')) {
      return false;
    }
    const avgPrice = (line.fromPrice + line.toPrice) / 2;
    if (patternPriceMatchesReference(avgPrice, levelPrices)) {
      return false;
    }
    const priceSpan = Math.max(
      Math.abs(line.fromPrice),
      Math.abs(line.toPrice),
      1,
    );
    return Math.abs(line.fromPrice - line.toPrice) / priceSpan >= 0.001;
  });
}

/** Formats a reco price-line axis title from overlay kind and optional level label. */
export function formatRecoAxisLabel(
  kind: 'target' | 'invalidation' | 'level',
  options?: { levelLabel?: string; targetIndex?: number; targetCount?: number },
): string {
  if (kind === 'target') {
    const count = options?.targetCount ?? 1;
    const index = options?.targetIndex ?? 0;
    return count > 1 ? `Target ${index + 1}` : 'Target';
  }
  if (kind === 'invalidation') {
    return 'Invalidation';
  }
  const raw = options?.levelLabel?.trim();
  if (!raw) {
    return 'Level';
  }
  return raw
    .split(/[\s_-]+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

/** Shared level label vocabulary for live chart axis and rich SVG chips. */
export const formatPatternLevelLabel = formatRecoAxisLabel;
