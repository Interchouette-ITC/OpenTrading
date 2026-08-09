// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { LogicalRange } from './chart-logical-range.util';

/** True when logical from/to are finite and span is positive. */
export function isValidLogicalPlacement(
  range: LogicalRange | null,
): range is LogicalRange {
  if (!range) {
    return false;
  }
  const { from, to } = range;
  if (!Number.isFinite(from) || !Number.isFinite(to)) {
    return false;
  }
  return to - from > 0;
}

/** True when series length matches candle count (both non-negative integers). */
export function seriesLengthMatchesCandleCount(
  seriesLength: number | null,
  candleCount: number,
): boolean {
  if (seriesLength == null || !Number.isInteger(seriesLength)) {
    return false;
  }
  if (!Number.isInteger(candleCount) || candleCount < 0) {
    return false;
  }
  return seriesLength === candleCount;
}

/**
 * True when live-edge placement pins `to` at lastIndex + rightOffsetBars
 * (exact match; callers pass the intended offset).
 */
export function isLiveEdgeLogicalPlacement(
  range: LogicalRange | null,
  candleCount: number,
  rightOffsetBars: number,
): boolean {
  if (!isValidLogicalPlacement(range) || candleCount <= 0) {
    return false;
  }
  if (!Number.isFinite(rightOffsetBars)) {
    return false;
  }
  const lastIndex = candleCount - 1;
  const expectedTo = lastIndex + rightOffsetBars;
  return range.to === expectedTo;
}

/** Price / Pattern placement checks used by Vitest and e2e probes. */
export function assertPricePlacementInvariants(input: {
  logicalRange: LogicalRange | null;
  candleCount: number;
  seriesLength: number | null;
  rightOffsetBars?: number;
  requireLiveEdge?: boolean;
}): void {
  if (!isValidLogicalPlacement(input.logicalRange)) {
    throw new Error('assertPricePlacementInvariants: invalid logical range');
  }
  if (!seriesLengthMatchesCandleCount(input.seriesLength, input.candleCount)) {
    throw new Error(
      `assertPricePlacementInvariants: seriesLength ${input.seriesLength} !== candleCount ${input.candleCount}`,
    );
  }
  if (input.requireLiveEdge) {
    const offset = input.rightOffsetBars;
    if (offset == null || !Number.isFinite(offset)) {
      throw new Error(
        'assertPricePlacementInvariants: rightOffsetBars required for live edge',
      );
    }
    if (
      !isLiveEdgeLogicalPlacement(input.logicalRange, input.candleCount, offset)
    ) {
      const to = input.logicalRange?.to;
      throw new Error(
        `assertPricePlacementInvariants: not live-edge (to=${to}, expected lastIndex+${offset})`,
      );
    }
  }
}
