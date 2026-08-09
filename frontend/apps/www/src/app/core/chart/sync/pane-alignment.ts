// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { LogicalRange } from './chart-logical-range.util';
import {
  visibleTimeRangesEqual,
  type VisibleTimeRange,
} from './visible-time-range';

function rangesEqual(a: LogicalRange, b: LogicalRange, tolerance = 0): boolean {
  return (
    Math.abs(a.from - b.from) <= tolerance && Math.abs(a.to - b.to) <= tolerance
  );
}

/** Throws when pane logical ranges disagree beyond tolerance. */
export function assertAllPanesAligned(
  paneRanges: Map<string, LogicalRange | null>,
  tolerance = 0,
): void {
  let baseline: LogicalRange | null = null;
  for (const range of paneRanges.values()) {
    if (range) {
      baseline = range;
      break;
    }
  }
  if (!baseline) {
    throw new Error('assertAllPanesAligned: no pane has a logical range');
  }
  for (const [paneId, range] of paneRanges) {
    if (!range || !rangesEqual(range, baseline, tolerance)) {
      throw new Error(
        `assertAllPanesAligned: pane ${paneId} misaligned (expected [${baseline.from},${baseline.to}], got ${range ? `[${range.from},${range.to}]` : 'null'})`,
      );
    }
  }
}

/** Returns true when every non-null pane range matches the widest-to baseline. */
export function allPanesAligned(
  paneRanges: Map<string, LogicalRange | null>,
  tolerance = 0,
): boolean {
  try {
    assertAllPanesAligned(paneRanges, tolerance);
    return true;
  } catch {
    return false;
  }
}

/** Throws when pane visible UTC periods disagree. */
export function assertPaneVisiblePeriodsAligned(
  panePeriods: Map<string, VisibleTimeRange | null>,
): void {
  let baseline: VisibleTimeRange | null = null;
  for (const period of panePeriods.values()) {
    if (period) {
      baseline = period;
      break;
    }
  }
  if (!baseline) {
    throw new Error(
      'assertPaneVisiblePeriodsAligned: no pane has a visible period',
    );
  }
  for (const [paneId, period] of panePeriods) {
    if (!period || !visibleTimeRangesEqual(period, baseline)) {
      throw new Error(
        `assertPaneVisiblePeriodsAligned: pane ${paneId} period diverged`,
      );
    }
  }
}

/** Returns true when every pane shares the same visible UTC period. */
export function paneVisiblePeriodsAligned(
  panePeriods: Map<string, VisibleTimeRange | null>,
): boolean {
  try {
    assertPaneVisiblePeriodsAligned(panePeriods);
    return true;
  } catch {
    return false;
  }
}
