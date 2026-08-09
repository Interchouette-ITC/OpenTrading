// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { detect_reversal_bar } from 'open-trading-wasm';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { ReversalPatternId } from '../types/alert.types';

/** WASM reversal codes returned by `detect_reversal_bar`. */
export const REVERSAL_KIND_NONE = 0;
export const REVERSAL_KIND_BULLISH_ENGULFING = 1;
export const REVERSAL_KIND_BEARISH_ENGULFING = 2;
export const REVERSAL_KIND_HAMMER = 3;
export const REVERSAL_KIND_SHOOTING_STAR = 4;
export const REVERSAL_KIND_DOJI = 5;

export type ReversalKindCode =
  | typeof REVERSAL_KIND_NONE
  | typeof REVERSAL_KIND_BULLISH_ENGULFING
  | typeof REVERSAL_KIND_BEARISH_ENGULFING
  | typeof REVERSAL_KIND_HAMMER
  | typeof REVERSAL_KIND_SHOOTING_STAR
  | typeof REVERSAL_KIND_DOJI;

export interface ReversalMatch {
  code: ReversalKindCode;
  patternId: ReversalPatternId;
}

function patternFlagsBitmask(patterns: readonly ReversalPatternId[]): number {
  let flags = 0;
  if (patterns.includes('engulfing')) flags |= 1;
  if (patterns.includes('hammer')) flags |= 2;
  if (patterns.includes('doji')) flags |= 4;
  return flags;
}

function patternIdForCode(code: ReversalKindCode): ReversalPatternId | null {
  switch (code) {
    case REVERSAL_KIND_BULLISH_ENGULFING:
    case REVERSAL_KIND_BEARISH_ENGULFING:
      return 'engulfing';
    case REVERSAL_KIND_HAMMER:
    case REVERSAL_KIND_SHOOTING_STAR:
      return 'hammer';
    case REVERSAL_KIND_DOJI:
      return 'doji';
    default:
      return null;
  }
}

/** Detects reversal on `barIndex` using WASM heuristics. */
export function detectReversalOnBar(
  candles: OhlcCandle[],
  barIndex: number,
  patterns: readonly ReversalPatternId[],
): ReversalMatch | null {
  if (patterns.length === 0 || barIndex < 0 || barIndex >= candles.length) {
    return null;
  }

  const flags = patternFlagsBitmask(patterns);
  const open = Float64Array.from(candles, (c) => c.open);
  const high = Float64Array.from(candles, (c) => c.high);
  const low = Float64Array.from(candles, (c) => c.low);
  const close = Float64Array.from(candles, (c) => c.close);
  const volume = Float64Array.from(candles, (c) => c.volume);

  const code = detect_reversal_bar(
    open,
    high,
    low,
    close,
    volume,
    barIndex,
    flags,
  ) as ReversalKindCode;

  if (code === REVERSAL_KIND_NONE) {
    return null;
  }

  const patternId = patternIdForCode(code);
  if (!patternId) {
    return null;
  }

  return { code, patternId };
}

/** Reversal patterns enabled. */
export function reversalPatternsEnabled(
  patterns: readonly ReversalPatternId[] | undefined,
): boolean {
  return (patterns?.length ?? 0) > 0;
}
