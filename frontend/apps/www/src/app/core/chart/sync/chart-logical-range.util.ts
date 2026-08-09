// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi } from 'lightweight-charts';

/** Visible logical bar window (`from`/`to` indices on the time scale). */
export interface LogicalRange {
  from: number;
  to: number;
}

/** Logical-index margin used to detect when `to` is on the latest bars. */
export const VIEWPORT_LIVE_EDGE_TOLERANCE = 0.25;

export interface TailLogicalRangeExtendResult {
  applied: boolean;
  delta: number;
  range: LogicalRange | null;
}

/** Computes tail-anchored logical range shift when bar count grows at the series tail. */
export function computeExtendedLogicalRangeForAddedBars(
  prevBarCount: number,
  newBarCount: number,
  rangeBefore: LogicalRange | null,
): TailLogicalRangeExtendResult {
  if (prevBarCount <= 0 || newBarCount <= prevBarCount || !rangeBefore) {
    return { applied: false, delta: 0, range: null };
  }
  const delta = newBarCount - prevBarCount;
  const prevLastIndex = prevBarCount - 1;
  if (rangeBefore.to < prevLastIndex - VIEWPORT_LIVE_EDGE_TOLERANCE) {
    return { applied: false, delta: 0, range: null };
  }
  const shifted = {
    from: rangeBefore.from + delta,
    to: rangeBefore.to + delta,
  };
  return {
    applied: true,
    delta,
    range: shifted,
  };
}

/**
 * When setData grows the series at the tail and the viewport was anchored on the
 * previous last bar, shift logical `to` by the added bar count so new bars stay visible.
 */
export function extendLogicalRangeForAddedBars(
  chart: IChartApi | null,
  prevBarCount: number,
  newBarCount: number,
  rangeBefore: LogicalRange | null,
): { applied: boolean; delta: number } {
  const computed = computeExtendedLogicalRangeForAddedBars(
    prevBarCount,
    newBarCount,
    rangeBefore,
  );
  if (!chart || !computed.applied || !computed.range) {
    return { applied: false, delta: 0 };
  }
  try {
    chart.timeScale().setVisibleLogicalRange(computed.range);
    return { applied: true, delta: computed.delta };
  } catch {
    return { applied: false, delta: 0 };
  }
}

/** Extends tail-anchored logical range when bar count grows at the series tail. */
export function extendPaneTailIfAnchored(
  chart: IChartApi | null,
  prevBarCount: number,
  newBarCount: number,
): { applied: boolean; delta: number } {
  if (!chart || newBarCount <= prevBarCount) {
    return { applied: false, delta: 0 };
  }
  const rangeBefore = chart.timeScale().getVisibleLogicalRange();
  return extendLogicalRangeForAddedBars(
    chart,
    prevBarCount,
    newBarCount,
    rangeBefore,
  );
}
