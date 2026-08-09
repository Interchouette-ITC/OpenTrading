// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi, UTCTimestamp } from 'lightweight-charts';
import type { LogicalRange } from '../sync/chart-logical-range.util';
import type { VisibleTimeRange } from '../sync/visible-time-range';

/** Viewport snapshot captured before Candles↔AH setData. */
export type PriceModeCarrySnapshot = {
  logical: LogicalRange;
  time: VisibleTimeRange | null;
};

function isValidLogical(range: LogicalRange | null): range is LogicalRange {
  return (
    range != null &&
    Number.isFinite(range.from) &&
    Number.isFinite(range.to) &&
    range.to > range.from
  );
}

function isValidTime(
  range: VisibleTimeRange | null,
): range is VisibleTimeRange {
  return (
    range != null &&
    Number.isFinite(range.from) &&
    Number.isFinite(range.to) &&
    range.to > range.from
  );
}

/** Reads Price pane logical + visible time for mode-switch carry. */
export function capturePriceModeCarry(
  chart: IChartApi | null,
): PriceModeCarrySnapshot | null {
  const timeScale = chart?.timeScale();
  if (!timeScale) {
    return null;
  }
  const logical = timeScale.getVisibleLogicalRange() ?? null;
  if (!isValidLogical(logical)) {
    return null;
  }
  const rawTime = timeScale.getVisibleRange() ?? null;
  const time =
    rawTime != null
      ? {
          from: Number(rawTime.from),
          to: Number(rawTime.to),
        }
      : null;
  return {
    logical: { from: logical.from, to: logical.to },
    time: isValidTime(time) ? time : null,
  };
}

/**
 * Restores logical and visible time after mode setData.
 * Time first (shared UTC window), then logical; returns applied logical.
 */
export function restorePriceModeCarry(
  chart: IChartApi | null,
  carry: PriceModeCarrySnapshot,
): LogicalRange | null {
  const timeScale = chart?.timeScale();
  if (!timeScale || !isValidLogical(carry.logical)) {
    return null;
  }
  try {
    if (isValidTime(carry.time)) {
      timeScale.setVisibleRange({
        from: carry.time.from as UTCTimestamp,
        to: carry.time.to as UTCTimestamp,
      });
    }
    timeScale.setVisibleLogicalRange({
      from: carry.logical.from,
      to: carry.logical.to,
    });
  } catch {
    return null;
  }
  const applied = timeScale.getVisibleLogicalRange() ?? carry.logical;
  return isValidLogical(applied) ? applied : carry.logical;
}
