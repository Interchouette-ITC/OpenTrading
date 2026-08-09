// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { CandlestickData, UTCTimestamp } from 'lightweight-charts';
import type { OhlcCandle } from '../load/chart.service';
import { openTimeMsToUtcTimestamp } from '../sync/chart-time.util';
import { ohlcCandlesFingerprint } from './price-candle-series.cache';
import { buildHeikinAshiCandlestickData } from '../indicators/indicator-data.util';

interface HeikinAshiCacheEntry {
  fingerprint: string;
  series: CandlestickData<UTCTimestamp>[];
  openTimes: number[];
}

let cache: HeikinAshiCacheEntry | null = null;

/** Clears the module HA series cache (tests / instrument teardown). */
export function clearHeikinAshiSeriesCache(): void {
  cache = null;
}

/**
 * Returns HA candlestick series for `candles`, reusing a fingerprint cache.
 * Same-length last-bar ticks and single-bar appends update only the tail.
 */
export function getCachedHeikinAshiCandlestickData(
  candles: OhlcCandle[],
): CandlestickData<UTCTimestamp>[] {
  if (candles.length === 0) {
    cache = null;
    return [];
  }

  const fingerprint = ohlcCandlesFingerprint(candles);
  if (cache && cache.fingerprint === fingerprint) {
    return cache.series;
  }

  if (cache && canIncrementalUpdate(cache, candles)) {
    const next = applyIncrementalHa(cache, candles);
    cache = {
      fingerprint,
      series: next,
      openTimes: candles.map((c) => c.open_time),
    };
    return cache.series;
  }

  const series = buildHeikinAshiCandlestickData(candles);
  cache = {
    fingerprint,
    series,
    openTimes: candles.map((c) => c.open_time),
  };
  return cache.series;
}

/** Last HA bar only (for series.update); may rebuild cache. */
export function getCachedHeikinAshiLastBar(
  candles: OhlcCandle[],
): CandlestickData<UTCTimestamp> | null {
  const series = getCachedHeikinAshiCandlestickData(candles);
  return series[series.length - 1] ?? null;
}

function canIncrementalUpdate(
  entry: HeikinAshiCacheEntry,
  candles: OhlcCandle[],
): boolean {
  if (entry.series.length === 0) {
    return false;
  }
  if (candles.length === entry.series.length) {
    return openTimesEqualPrefix(entry.openTimes, candles, candles.length - 1);
  }
  if (candles.length === entry.series.length + 1) {
    return openTimesEqualPrefix(
      entry.openTimes,
      candles,
      entry.openTimes.length,
    );
  }
  return false;
}

function openTimesEqualPrefix(
  openTimes: readonly number[],
  candles: readonly OhlcCandle[],
  count: number,
): boolean {
  if (openTimes.length < count || candles.length < count) {
    return false;
  }
  for (let i = 0; i < count; i += 1) {
    if (openTimes[i] !== candles[i]?.open_time) {
      return false;
    }
  }
  return true;
}

function applyIncrementalHa(
  entry: HeikinAshiCacheEntry,
  candles: OhlcCandle[],
): CandlestickData<UTCTimestamp>[] {
  const next = entry.series.slice();
  if (candles.length === entry.series.length) {
    const prevHa = next[next.length - 2];
    const lastCandle = candles[candles.length - 1];
    if (!lastCandle) {
      return buildHeikinAshiCandlestickData(candles);
    }
    if (!prevHa) {
      next[0] = haFromOhlc(null, lastCandle);
    } else {
      next[next.length - 1] = haFromOhlc(prevHa, lastCandle);
    }
    return next;
  }

  const prevHa = next[next.length - 1];
  const lastCandle = candles[candles.length - 1];
  if (!prevHa || !lastCandle) {
    return buildHeikinAshiCandlestickData(candles);
  }
  next.push(haFromOhlc(prevHa, lastCandle));
  return next;
}

function haFromOhlc(
  prevHa: CandlestickData<UTCTimestamp> | null,
  candle: OhlcCandle,
): CandlestickData<UTCTimestamp> {
  const haClose = (candle.open + candle.high + candle.low + candle.close) / 4;
  const haOpen =
    prevHa == null
      ? (candle.open + candle.close) / 2
      : (prevHa.open + prevHa.close) / 2;
  const haHigh = Math.max(candle.high, haOpen, haClose);
  const haLow = Math.min(candle.low, haOpen, haClose);
  return {
    time: openTimeMsToUtcTimestamp(candle.open_time) as UTCTimestamp,
    open: haOpen,
    high: haHigh,
    low: haLow,
    close: haClose,
  };
}
