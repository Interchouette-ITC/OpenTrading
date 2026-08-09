// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import type { PixelPoint } from './pattern-viewport-pixel.util';

function normalizeLabel(label: string | undefined): string {
  return (label ?? '').toLowerCase();
}

/** Line label hints upper. */
export function lineLabelHintsUpper(label: string | undefined): boolean {
  const normalized = normalizeLabel(label);
  return (
    normalized.includes('upper') ||
    normalized.includes('resistance') ||
    normalized.includes('top') ||
    (normalized.includes('neckline') && normalized.includes('high'))
  );
}

/** Line label hints lower. */
export function lineLabelHintsLower(label: string | undefined): boolean {
  const normalized = normalizeLabel(label);
  return (
    normalized.includes('lower') ||
    normalized.includes('support') ||
    normalized.includes('bottom') ||
    (normalized.includes('neckline') && normalized.includes('low'))
  );
}

function lineAvgPrice(line: PatternTrendlineOverlay): number {
  return (line.fromPrice + line.toPrice) / 2;
}

/** Classifies trendlines into upper and lower boundaries; infers from price when labels missing. */
export function classifyBoundaryLines(lines: PatternTrendlineOverlay[]): {
  upper: PatternTrendlineOverlay[];
  lower: PatternTrendlineOverlay[];
} {
  const labeledUpper: PatternTrendlineOverlay[] = [];
  const labeledLower: PatternTrendlineOverlay[] = [];

  for (const line of lines) {
    if (lineLabelHintsUpper(line.label)) {
      labeledUpper.push(line);
    } else if (lineLabelHintsLower(line.label)) {
      labeledLower.push(line);
    }
  }

  if (labeledUpper.length > 0 && labeledLower.length > 0) {
    return { upper: labeledUpper, lower: labeledLower };
  }

  if (lines.length < 2) {
    return { upper: labeledUpper, lower: labeledLower };
  }

  const sorted = [...lines].sort((a, b) => lineAvgPrice(b) - lineAvgPrice(a));
  const upper =
    labeledUpper.length > 0 ? labeledUpper : [sorted[0] ?? lines[0]];
  const lower =
    labeledLower.length > 0
      ? labeledLower
      : [sorted[sorted.length - 1] ?? lines[lines.length - 1]];

  return { upper, lower };
}

/** Builds a zone quadrilateral from upper/lower boundary pixel endpoints (left-to-right). */
export function zoneCornersFromBoundaryPixels(
  upperFrom: PixelPoint,
  upperTo: PixelPoint,
  lowerFrom: PixelPoint,
  lowerTo: PixelPoint,
  upperFromBar: number,
  upperToBar: number,
  lowerFromBar: number,
  lowerToBar: number,
): PixelPoint[] {
  const leftBar = Math.min(upperFromBar, upperToBar, lowerFromBar, lowerToBar);
  const rightBar = Math.max(upperFromBar, upperToBar, lowerFromBar, lowerToBar);

  const pick = (
    from: PixelPoint,
    to: PixelPoint,
    fromBar: number,
    toBar: number,
    side: 'left' | 'right',
  ): PixelPoint => {
    if (side === 'left') {
      return fromBar <= toBar ? from : to;
    }
    return fromBar >= toBar ? from : to;
  };

  const upperLeft = pick(upperFrom, upperTo, upperFromBar, upperToBar, 'left');
  const upperRight = pick(
    upperFrom,
    upperTo,
    upperFromBar,
    upperToBar,
    'right',
  );
  const lowerLeft = pick(lowerFrom, lowerTo, lowerFromBar, lowerToBar, 'left');
  const lowerRight = pick(
    lowerFrom,
    lowerTo,
    lowerFromBar,
    lowerToBar,
    'right',
  );

  if (leftBar === rightBar) {
    return [upperLeft, upperRight, lowerRight, lowerLeft];
  }

  return [upperLeft, upperRight, lowerRight, lowerLeft];
}
