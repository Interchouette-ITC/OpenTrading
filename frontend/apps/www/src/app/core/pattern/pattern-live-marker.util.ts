// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { FamilyPrimitive } from './pattern-family.util';
import { patternPriceMatchesReference } from './pattern-level-overlay.util';

/** Drops live markers that are geometry-only or sit on a level price. */
export function filterLivePatternMarkers(
  markers: FamilyPrimitive[],
  levelPrices: number[],
): FamilyPrimitive[] {
  return markers.filter(
    (marker) =>
      marker.kind !== 'reversal_swing' &&
      !patternPriceMatchesReference(marker.price, levelPrices),
  );
}

/** True when the exit-point dot should paint (no other marker on the same bar). */
export function exitPointMarkerAllowed(
  exitBarIndex: number | null | undefined,
  markers: FamilyPrimitive[],
): boolean {
  if (exitBarIndex == null) {
    return false;
  }
  return !markers.some((marker) => marker.barIndex === exitBarIndex);
}
