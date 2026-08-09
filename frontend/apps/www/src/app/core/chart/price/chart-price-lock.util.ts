// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Price range (Y) per visible bar when lock price / bar ratio is on. */
export function priceRangePerBar(
  priceFrom: number,
  priceTo: number,
  barSpan: number,
): number | null {
  if (barSpan <= 0) {
    return null;
  }
  return (priceTo - priceFrom) / barSpan;
}

/** True when visible bar count changed enough to rescale Y while locked. */
export function visibleBarSpanChangedForLock(
  prev: number,
  next: number,
): boolean {
  const epsilon = Math.max(1e-9 * Math.abs(prev), 1e-9);
  return Math.abs(next - prev) > epsilon;
}

export type LockedRatioApplySkipReason = 'not_locked' | 'pan_only' | 'invalid';

export type LockedRatioApplyResult =
  | { action: 'skip'; reason: LockedRatioApplySkipReason }
  | { action: 'set'; from: number; to: number; barSpan: number };

export interface LockedRatioApplyInput {
  locked: boolean;
  priceRangePerBar: number | null;
  lastAppliedBarSpan: number | null;
  barSpan: number;
  currentPriceFrom: number;
  currentPriceTo: number;
}

/** Computes Y range after X zoom while lock price / bar ratio is on. */
export function computeLockedRatioYRange(
  input: LockedRatioApplyInput,
): LockedRatioApplyResult {
  if (!input.locked || input.priceRangePerBar == null) {
    return { action: 'skip', reason: 'not_locked' };
  }
  if (input.barSpan <= 0) {
    return { action: 'skip', reason: 'invalid' };
  }
  if (
    input.lastAppliedBarSpan != null &&
    !visibleBarSpanChangedForLock(input.lastAppliedBarSpan, input.barSpan)
  ) {
    return { action: 'skip', reason: 'pan_only' };
  }
  const priceSpan = input.barSpan * input.priceRangePerBar;
  const mid = (input.currentPriceFrom + input.currentPriceTo) / 2;
  return {
    action: 'set',
    from: mid - priceSpan / 2,
    to: mid + priceSpan / 2,
    barSpan: input.barSpan,
  };
}

export interface LockedRatioCaptureInput {
  priceFrom: number;
  priceTo: number;
  logicalFrom: number;
  logicalTo: number;
}

export type LockedRatioCaptureResult =
  | { ok: true; priceRangePerBar: number; barSpan: number }
  | { ok: false };

/** Captures lock ratio from current Y range and visible logical range. */
export function captureLockedRatio(
  input: LockedRatioCaptureInput,
): LockedRatioCaptureResult {
  const barSpan = input.logicalTo - input.logicalFrom;
  const ratio = priceRangePerBar(input.priceFrom, input.priceTo, barSpan);
  if (ratio == null) {
    return { ok: false };
  }
  return { ok: true, priceRangePerBar: ratio, barSpan };
}
