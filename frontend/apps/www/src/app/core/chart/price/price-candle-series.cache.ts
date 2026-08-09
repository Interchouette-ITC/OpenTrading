// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../load/chart.service';

/** Fingerprint for OHLC arrays; used to skip redundant chart setData calls. */
export function ohlcCandlesFingerprint(candles: OhlcCandle[]): string {
  if (candles.length === 0) return '';
  const first = candles[0];
  const last = candles[candles.length - 1];
  return `${candles.length}:${first.open_time}:${last.open_time}:${last.open}:${last.high}:${last.low}:${last.close}:${last.volume}`;
}
