// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../load/chart.service';
import { canApplyIncrementalBarUpdate } from '../price/candle-close.util';
import { ohlcCandlesFingerprint } from '../price/price-candle-series.cache';

export type IndicatorApplyPath = 'skipped' | 'incremental' | 'full';

export interface IndicatorApplyPathInput {
  candles: OhlcCandle[];
  lastCandles: OhlcCandle[];
  lastFingerprint: string;
  skipIdenticalFingerprint: boolean;
  supportsIncremental: boolean;
}

/** Resolves whether an indicator pane should skip, update last bar, or full setData. */
export function resolveIndicatorApplyPath(
  input: IndicatorApplyPathInput,
): IndicatorApplyPath {
  if (input.candles.length === 0) {
    return 'skipped';
  }
  if (input.skipIdenticalFingerprint) {
    const fingerprint = ohlcCandlesFingerprint(input.candles);
    if (fingerprint === input.lastFingerprint) {
      return 'skipped';
    }
  }
  if (
    input.supportsIncremental &&
    input.lastCandles.length > 0 &&
    canApplyIncrementalBarUpdate(input.lastCandles, input.candles)
  ) {
    return 'incremental';
  }
  return 'full';
}
