// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { LogicalRange } from './chart-logical-range.util';
import { computeExtendedLogicalRangeForAddedBars } from './chart-logical-range.util';

export interface VisibleTimeRange {
  from: number;
  to: number;
}

export interface TailVisibleTimeExtendResult {
  applied: boolean;
  delta: number;
  range: VisibleTimeRange | null;
}

/** Shifts a tail-anchored visible time window when bar count grows at the series tail. */
export function computeExtendedVisibleTimeRangeForAddedBars(
  prevBarCount: number,
  newBarCount: number,
  logicalRangeBefore: LogicalRange | null,
  timeRangeBefore: VisibleTimeRange | null,
  barIntervalSec: number,
): TailVisibleTimeExtendResult {
  const logical = computeExtendedLogicalRangeForAddedBars(
    prevBarCount,
    newBarCount,
    logicalRangeBefore,
  );
  if (
    !logical.applied ||
    !timeRangeBefore ||
    barIntervalSec <= 0 ||
    !Number.isFinite(timeRangeBefore.from) ||
    !Number.isFinite(timeRangeBefore.to)
  ) {
    return { applied: false, delta: 0, range: null };
  }
  const shift = logical.delta * barIntervalSec;
  return {
    applied: true,
    delta: logical.delta,
    range: {
      from: timeRangeBefore.from + shift,
      to: timeRangeBefore.to + shift,
    },
  };
}

/** Returns true when two visible time ranges match within one second. */
export function visibleTimeRangesEqual(
  a: VisibleTimeRange,
  b: VisibleTimeRange,
): boolean {
  return Math.abs(a.from - b.from) < 1 && Math.abs(a.to - b.to) < 1;
}

/** Builds a scrolled visible time window anchored on the new tail bar open time. */
export function computeVisibleTimeRangeForTailBar(
  timeRangeBefore: VisibleTimeRange,
  tailOpenTimeMs: number,
): VisibleTimeRange | null {
  if (tailOpenTimeMs <= 0) {
    return null;
  }
  const tailSec = tailOpenTimeMs / 1000;
  if (!Number.isFinite(tailSec)) {
    return null;
  }
  const windowWidth = timeRangeBefore.to - timeRangeBefore.from;
  if (!Number.isFinite(windowWidth) || windowWidth <= 0) {
    return null;
  }
  return { from: tailSec - windowWidth, to: tailSec };
}
