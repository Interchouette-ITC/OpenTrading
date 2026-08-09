// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { VIEWPORT_LIVE_EDGE_TOLERANCE } from './chart-logical-range.util';
import type { VisibleTimeRange } from './visible-time-range';
import type { LogicalRange } from './chart-logical-range.util';

/** Logical/time viewport snapshot for reload restore. */
export interface ChartViewportCarry {
  rightOffsetBars: number;
  visibleBarSpan: number;
  atLiveEdge: boolean;
  timeRange: VisibleTimeRange | null;
}

/** Logical bars past the last index, floored at `minOffset`. */
export function computeRightOffsetBars(
  range: LogicalRange,
  barCount: number,
  minOffset: number,
): number {
  if (barCount <= 0) {
    return Math.max(0, minOffset);
  }
  const lastIndex = barCount - 1;
  return Math.max(minOffset, range.to - lastIndex);
}

/** True when `range.to` is near or past the last bar index. */
export function isLogicalRangeAtLiveEdge(
  range: LogicalRange,
  barCount: number,
  tolerance = VIEWPORT_LIVE_EDGE_TOLERANCE,
): boolean {
  if (barCount <= 0) {
    return true;
  }
  const lastIndex = barCount - 1;
  return range.to >= lastIndex - tolerance;
}

/** Live-edge logical window from bar count, right offset, and visible span. */
export function buildLiveEdgeLogicalRange(
  candleCount: number,
  rightOffsetBars: number,
  visibleBarSpan: number,
): LogicalRange | null {
  if (
    candleCount <= 0 ||
    !Number.isFinite(rightOffsetBars) ||
    !Number.isFinite(visibleBarSpan) ||
    visibleBarSpan <= 0
  ) {
    return null;
  }
  const to = candleCount - 1 + rightOffsetBars;
  const from = to - visibleBarSpan;
  if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
    return null;
  }
  return { from, to };
}

export type ResolvedViewportCarryTarget =
  | { mode: 'logical'; range: LogicalRange }
  | {
      mode: 'time';
      timeRange: VisibleTimeRange;
      rightOffsetBars: number;
      visibleBarSpan: number;
    };

/** Maps a carry snapshot to the viewport target for the new bar count. */
export function resolveViewportCarryTarget(
  carry: ChartViewportCarry,
  candleCount: number,
  minRightOffsetBars: number,
): ResolvedViewportCarryTarget | null {
  const rightOffsetBars = Math.max(minRightOffsetBars, carry.rightOffsetBars);

  if (!carry.atLiveEdge && carry.timeRange) {
    return {
      mode: 'time',
      timeRange: carry.timeRange,
      rightOffsetBars,
      visibleBarSpan: carry.visibleBarSpan,
    };
  }

  const logical = buildLiveEdgeLogicalRange(
    candleCount,
    rightOffsetBars,
    carry.visibleBarSpan,
  );
  if (!logical) {
    return null;
  }
  return { mode: 'logical', range: logical };
}

/** Builds a carry snapshot from the current logical viewport. */
export function buildViewportCarry(
  range: LogicalRange,
  barCount: number,
  timeRange: VisibleTimeRange | null,
  minRightOffset: number,
): ChartViewportCarry {
  return {
    rightOffsetBars: computeRightOffsetBars(range, barCount, minRightOffset),
    visibleBarSpan: range.to - range.from,
    atLiveEdge: isLogicalRangeAtLiveEdge(range, barCount),
    timeRange,
  };
}
