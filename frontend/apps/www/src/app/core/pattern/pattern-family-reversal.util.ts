// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternBarViewport } from './pattern-chart-time.util';
import {
  clampSpanToActionWindow,
  isBarInActionWindow,
  resolveActionBarSpan,
} from './pattern-action-window.util';
import {
  collectLineEndpoints,
  dedupeEndpoints,
  normalizeLabel,
  resolveBarIndex,
} from './pattern-family-endpoints.util';
import type { FamilyPrimitive } from './pattern-family-types.util';
import {
  patternZoneFloorPrice,
  reversalSwingRespectsStructure,
} from './pattern-exit-point.util';

const REVERSAL_LOCAL_EXTREMA_RADIUS = 2;
const REVERSAL_MIN_PEAK_SEPARATION_BARS = 4;
const REVERSAL_MIN_SWING_SPAN_FRAC = 0.1;
const REVERSAL_VISION_MIN_BAR_GAP = 4;

/** Minimum bar separation required between two reversal swing anchors. */
export function resolveMinReversalSwingBarGap(
  spanStart: number,
  spanEnd: number,
): number {
  const width = Math.max(1, spanEnd - spanStart);
  return Math.max(
    REVERSAL_MIN_PEAK_SEPARATION_BARS,
    Math.floor(width * REVERSAL_MIN_SWING_SPAN_FRAC),
  );
}

/** Reversal swing span bars. */
export function reversalSwingSpanBars(
  swings: Array<{ barIndex: number }>,
): number {
  if (swings.length < 2) {
    return 0;
  }
  const sorted = [...swings].sort((a, b) => a.barIndex - b.barIndex);
  return sorted[sorted.length - 1].barIndex - sorted[0].barIndex;
}

interface ReversalPivot {
  barIndex: number;
  price: number;
}

function resolveReversalSpan(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): { spanStart: number; spanEnd: number } {
  const action = resolveActionBarSpan(candles, viewport);
  const maxBar = action.end;
  let startBar =
    pattern.start_time != null
      ? resolveBarIndex(pattern.start_time, candles, viewport)
      : action.start;
  let endBar =
    pattern.end_time != null
      ? resolveBarIndex(pattern.end_time, candles, viewport)
      : maxBar;
  for (const endpoint of collectLineEndpoints(pattern)) {
    const bar = resolveBarIndex(endpoint.barIndex, candles, viewport);
    startBar = Math.min(startBar, bar);
    endBar = Math.max(endBar, bar);
  }
  const clamped = clampSpanToActionWindow(
    { start: Math.min(startBar, endBar), end: Math.max(startBar, endBar) },
    action,
  );
  return { spanStart: clamped.start, spanEnd: clamped.end };
}

function findLocalReversalExtrema(
  candles: OhlcCandle[],
  spanStart: number,
  spanEnd: number,
  bearish: boolean,
): ReversalPivot[] {
  const pivots: ReversalPivot[] = [];
  const radius = REVERSAL_LOCAL_EXTREMA_RADIUS;
  for (let bar = spanStart + radius; bar <= spanEnd - radius; bar += 1) {
    const candle = candles[bar];
    if (!candle) {
      continue;
    }
    const value = bearish ? candle.high : candle.low;
    let isExtremum = true;
    for (let delta = -radius; delta <= radius; delta += 1) {
      if (delta === 0) {
        continue;
      }
      const neighbor = candles[bar + delta];
      if (!neighbor) {
        isExtremum = false;
        break;
      }
      const neighborValue = bearish ? neighbor.high : neighbor.low;
      if (bearish ? neighborValue >= value : neighborValue <= value) {
        isExtremum = false;
        break;
      }
    }
    if (isExtremum) {
      pivots.push({ barIndex: bar, price: value });
    }
  }
  return pivots;
}

function selectSeparatedReversalPivots(
  pivots: ReversalPivot[],
  expectedPeaks: number,
  bearish: boolean,
  minGap = REVERSAL_MIN_PEAK_SEPARATION_BARS,
): ReversalPivot[] {
  const sorted = [...pivots].sort((a, b) =>
    bearish ? b.price - a.price : a.price - b.price,
  );
  const selected: ReversalPivot[] = [];
  for (const candidate of sorted) {
    if (
      selected.some(
        (pivot) => Math.abs(pivot.barIndex - candidate.barIndex) < minGap,
      )
    ) {
      continue;
    }
    selected.push(candidate);
    if (selected.length >= expectedPeaks) {
      break;
    }
  }
  return selected.sort((a, b) => a.barIndex - b.barIndex);
}

/** Picks well-separated same-height swing anchors inside the pattern span. */
function selectSimilarReversalSwingPair(
  pivots: ReversalPivot[],
  expectedSwings: number,
  spanStart: number,
  spanEnd: number,
  bearish: boolean,
): ReversalPivot[] {
  const minGap = resolveMinReversalSwingBarGap(spanStart, spanEnd);
  const spanWidth = Math.max(1, spanEnd - spanStart);
  const eligible = pivots.filter((pivot) => pivot.barIndex <= spanEnd - 1);
  if (eligible.length < expectedSwings) {
    return [];
  }
  if (expectedSwings !== 2) {
    return selectSeparatedReversalPivots(
      eligible,
      expectedSwings,
      bearish,
      minGap,
    );
  }
  let bestPair: [ReversalPivot, ReversalPivot] | null = null;
  let bestScore = Number.NEGATIVE_INFINITY;
  for (let left = 0; left < eligible.length; left += 1) {
    for (let right = left + 1; right < eligible.length; right += 1) {
      const first = eligible[left];
      const second = eligible[right];
      const ordered =
        first.barIndex <= second.barIndex ? [first, second] : [second, first];
      const barGap = ordered[1].barIndex - ordered[0].barIndex;
      if (barGap < minGap) {
        continue;
      }
      const midPrice = (ordered[0].price + ordered[1].price) / 2;
      const priceSimilarity =
        1 -
        Math.abs(ordered[0].price - ordered[1].price) /
          Math.max(Math.abs(midPrice), 1);
      if (priceSimilarity < 0.9) {
        continue;
      }
      const normalizedGap = barGap / spanWidth;
      const score = priceSimilarity * 2 + normalizedGap * 12;
      if (score > bestScore) {
        bestScore = score;
        bestPair = [ordered[0], ordered[1]];
      }
    }
  }
  if (!bestPair) {
    return selectSeparatedReversalPivots(
      eligible,
      expectedSwings,
      bearish,
      minGap,
    );
  }
  return bestPair;
}

function labeledPeaksAreUsable(
  labeled: FamilyPrimitive[],
  candlePivots: ReversalPivot[],
  candles: OhlcCandle[],
  bearish: boolean,
  spanStart: number,
  spanEnd: number,
  viewport?: PatternBarViewport,
): boolean {
  const sorted = [...labeled].sort((a, b) => a.barIndex - b.barIndex);
  const action = resolveActionBarSpan(candles, viewport);
  const minGap = resolveMinReversalSwingBarGap(spanStart, spanEnd);
  if (reversalSwingSpanBars(sorted) < minGap) {
    return false;
  }
  for (let index = 1; index < sorted.length; index += 1) {
    if (sorted[index].barIndex - sorted[index - 1].barIndex < minGap) {
      return false;
    }
  }
  if (sorted.length >= 2) {
    const minPrice = Math.min(...sorted.map((peak) => peak.price));
    const maxPrice = Math.max(...sorted.map((peak) => peak.price));
    const midPrice = (minPrice + maxPrice) / 2;
    if ((maxPrice - minPrice) / Math.max(Math.abs(midPrice), 1) > 0.08) {
      return false;
    }
  }
  for (const peak of sorted) {
    if (peak.barIndex >= spanEnd) {
      return false;
    }
    if (peak.barIndex < spanStart || peak.barIndex > spanEnd) {
      return false;
    }
    if (!isBarInActionWindow(peak.barIndex, action)) {
      return false;
    }
    const candle = candles[peak.barIndex];
    if (!candle) {
      return false;
    }
    const reference = bearish ? candle.high : candle.low;
    const base = Math.max(Math.abs(reference), 1);
    if (Math.abs(peak.price - reference) / base > 0.03) {
      return false;
    }
  }
  const spanWidth = Math.max(1, spanEnd - spanStart);
  const tailStart = spanEnd - Math.max(3, Math.floor(spanWidth * 0.2));
  const clusteredAtEnd = sorted.every((peak) => peak.barIndex >= tailStart);
  const earlierPivot = candlePivots.find((pivot) => pivot.barIndex < tailStart);
  if (clusteredAtEnd && earlierPivot != null) {
    return false;
  }
  return true;
}

function hintsPeak(label: string | undefined, bearish: boolean): boolean {
  const normalized = normalizeLabel(label);
  if (bearish) {
    return (
      normalized.includes('peak') ||
      normalized.includes('top') ||
      normalized.includes('resistance') ||
      normalized.includes('upper')
    );
  }
  return (
    normalized.includes('trough') ||
    normalized.includes('bottom') ||
    normalized.includes('support') ||
    normalized.includes('lower')
  );
}

function visionPeakSwings(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport: PatternBarViewport | undefined,
  bearish: boolean,
  expectedPeaks: number,
): FamilyPrimitive[] {
  const peaks = dedupeEndpoints(
    collectLineEndpoints(pattern).filter((endpoint) =>
      hintsPeak(endpoint.label, bearish),
    ),
  )
    .map((endpoint) => ({
      kind: 'reversal_swing' as const,
      barIndex: resolveBarIndex(endpoint.barIndex, candles, viewport),
      price: endpoint.price,
      label: bearish ? 'swing_high' : 'swing_low',
    }))
    .sort((a, b) => a.barIndex - b.barIndex);
  if (peaks.length < expectedPeaks) {
    return [];
  }
  const action = resolveActionBarSpan(candles, viewport);
  const zoneFloor = patternZoneFloorPrice(pattern);
  const filtered = peaks.filter(
    (peak) =>
      zoneFloor == null ||
      reversalSwingRespectsStructure(peak.price, zoneFloor, bearish),
  );
  if (filtered.length < expectedPeaks) {
    return [];
  }
  const inAction = filtered.filter(
    (peak) => peak.barIndex >= action.start && peak.barIndex <= action.end - 1,
  );
  const selected =
    inAction.length >= expectedPeaks
      ? inAction.slice(0, expectedPeaks)
      : filtered.slice(0, expectedPeaks);
  if (reversalSwingSpanBars(selected) < REVERSAL_VISION_MIN_BAR_GAP) {
    return [];
  }
  if (
    inAction.length < expectedPeaks &&
    selected.some((peak) => peak.barIndex < action.start)
  ) {
    return [];
  }
  return selected;
}

/** Resolves peak/trough swings for horizontal reversal zones (vision first, then candles). */
export function resolveReversalPeakSwings(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): FamilyPrimitive[] {
  const id = pattern.id.toLowerCase();
  const bearish = id.includes('top');
  const expectedPeaks = id.includes('triple') ? 3 : 2;
  const vision = visionPeakSwings(
    pattern,
    candles,
    viewport,
    bearish,
    expectedPeaks,
  );
  if (vision.length >= expectedPeaks) {
    return vision;
  }
  return inferReversalSwingsFromCandles(
    pattern,
    candles,
    viewport,
    bearish,
    expectedPeaks,
  );
}

function inferReversalSwingsFromCandles(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport: PatternBarViewport | undefined,
  bearish: boolean,
  expectedPeaks: number,
): FamilyPrimitive[] {
  const { spanStart, spanEnd } = resolveReversalSpan(
    pattern,
    candles,
    viewport,
  );
  const structureLevel = patternZoneFloorPrice(pattern);
  const rawExtrema = findLocalReversalExtrema(
    candles,
    spanStart,
    spanEnd,
    bearish,
  );
  const filteredExtrema =
    structureLevel != null
      ? rawExtrema.filter((pivot) =>
          reversalSwingRespectsStructure(pivot.price, structureLevel, bearish),
        )
      : rawExtrema;
  const minGap = resolveMinReversalSwingBarGap(spanStart, spanEnd);
  const candlePivots = selectSimilarReversalSwingPair(
    filteredExtrema,
    expectedPeaks,
    spanStart,
    spanEnd,
    bearish,
  );
  const candleUsable =
    candlePivots.length >= expectedPeaks &&
    reversalSwingSpanBars(candlePivots) >= minGap;

  const labeled = collectLineEndpoints(pattern)
    .filter((endpoint) => hintsPeak(endpoint.label, bearish))
    .map((endpoint) => ({
      kind: 'reversal_swing' as const,
      barIndex: resolveBarIndex(endpoint.barIndex, candles, viewport),
      price: endpoint.price,
      label: bearish ? 'swing_high' : 'swing_low',
    }));
  const deduped = dedupeEndpoints(
    labeled.map((marker) => ({
      barIndex: marker.barIndex,
      price: marker.price,
      label: marker.label,
    })),
  )
    .filter(
      (endpoint) =>
        structureLevel == null ||
        reversalSwingRespectsStructure(endpoint.price, structureLevel, bearish),
    )
    .map((endpoint) => ({
      kind: 'reversal_swing' as const,
      barIndex: endpoint.barIndex,
      price: endpoint.price,
      label: bearish ? 'swing_high' : 'swing_low',
    }));

  if (candleUsable) {
    return candlePivots.map((pivot) => ({
      kind: 'reversal_swing' as const,
      barIndex: pivot.barIndex,
      price: pivot.price,
      label: bearish ? 'swing_high' : 'swing_low',
    }));
  }

  if (
    deduped.length >= expectedPeaks &&
    labeledPeaksAreUsable(
      deduped,
      candlePivots,
      candles,
      bearish,
      spanStart,
      spanEnd,
      viewport,
    )
  ) {
    return deduped
      .sort((a, b) => a.barIndex - b.barIndex)
      .slice(0, expectedPeaks);
  }

  if (candlePivots.length >= expectedPeaks) {
    return candlePivots.map((pivot) => ({
      kind: 'reversal_swing' as const,
      barIndex: pivot.barIndex,
      price: pivot.price,
      label: bearish ? 'swing_high' : 'swing_low',
    }));
  }

  const swingCandidates: FamilyPrimitive[] = [];
  for (let bar = spanStart; bar <= spanEnd; bar += 1) {
    const candle = candles[bar];
    if (!candle) {
      continue;
    }
    const price = bearish ? candle.high : candle.low;
    if (
      structureLevel != null &&
      !reversalSwingRespectsStructure(price, structureLevel, bearish)
    ) {
      continue;
    }
    swingCandidates.push({
      kind: 'reversal_swing',
      barIndex: bar,
      price: bearish ? candle.high : candle.low,
      label: bearish ? 'swing_high' : 'swing_low',
    });
  }
  swingCandidates.sort((a, b) =>
    bearish ? b.price - a.price : a.price - b.price,
  );
  const pivots: FamilyPrimitive[] = [];
  for (const candidate of swingCandidates) {
    if (
      pivots.some(
        (pivot) => Math.abs(pivot.barIndex - candidate.barIndex) < minGap,
      )
    ) {
      continue;
    }
    pivots.push(candidate);
    if (pivots.length >= expectedPeaks) {
      break;
    }
  }
  return pivots.sort((a, b) => a.barIndex - b.barIndex);
}

/** Infer reversal swings. */
export function inferReversalSwings(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): FamilyPrimitive[] {
  return resolveReversalPeakSwings(pattern, candles, viewport);
}
