// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Min/max over numeric values; empty → fallback. */
export function minMaxOf(
  values: number[],
  empty: { min: number; max: number } = { min: 0, max: 0 },
): { min: number; max: number } {
  if (values.length === 0) return empty;
  return { min: Math.min(...values), max: Math.max(...values) };
}

/** Min/max clamped to a fixed scale floor/ceiling. */
export function minMaxClamped(
  values: number[],
  scaleMin: number,
  scaleMax: number,
): { min: number; max: number } {
  if (values.length === 0) return { min: scaleMin, max: scaleMax };
  return {
    min: Math.min(scaleMin, ...values),
    max: Math.max(scaleMax, ...values),
  };
}

/** Points with `time` in [fromSec, toSec]. */
export function filterByTimeRange<T extends { time: number }>(
  data: T[],
  fromSec: number,
  toSec: number,
): T[] {
  return data.filter((d) => d.time >= fromSec && d.time <= toSec);
}
