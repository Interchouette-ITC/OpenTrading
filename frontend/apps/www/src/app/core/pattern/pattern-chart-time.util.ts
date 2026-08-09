// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { UTCTimestamp } from 'lightweight-charts';
import type { OhlcCandle } from '../chart/load/chart.service';
import { openTimeMsToUtcTimestamp } from '../chart/sync/chart-time.util';

export interface PatternTimeSpan {
  startTime: number;
  endTime: number;
}

export interface PatternBarViewport {
  barOffset: number;
  barCount?: number;
  /** Vision index of the last candle with OHLC data. */
  lastCandleIndex?: number;
}

function candleTimeSec(candle: OhlcCandle): number {
  return Math.floor(candle.open_time / 1000);
}

function normalizeToUnixSeconds(time: number): number {
  if (time >= 1e12) {
    return Math.floor(time / 1000);
  }
  if (time >= 1e9) {
    return Math.floor(time);
  }
  return time;
}

function candleIndexToTimestamp(
  candles: OhlcCandle[],
  index: number,
): UTCTimestamp {
  const clamped = Math.max(0, Math.min(candles.length - 1, index));
  return openTimeMsToUtcTimestamp(candles[clamped].open_time) as UTCTimestamp;
}

/** Maps a vision bar index onto a candle array index using the visible offset. */
export function resolvePatternBarIndex(
  time: number,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): number {
  if (!Number.isFinite(time)) {
    return 0;
  }
  if (time < 1e9) {
    const offset = viewport?.barOffset ?? 0;
    const index = offset + Math.round(time);
    const maxFromViewport =
      viewport?.lastCandleIndex != null
        ? offset + viewport.lastCandleIndex
        : viewport?.barCount != null
          ? offset + Math.max(0, viewport.barCount - 1)
          : candles.length > 0
            ? candles.length - 1
            : index;
    const maxIndex =
      candles.length > 0
        ? Math.min(candles.length - 1, maxFromViewport)
        : maxFromViewport;
    return Math.max(0, Math.min(maxIndex, index));
  }
  if (candles.length === 0) {
    return 0;
  }
  const timeSec = normalizeToUnixSeconds(time);
  const firstSec = candleTimeSec(candles[0]);
  const lastSec = candleTimeSec(candles[candles.length - 1]);
  if (timeSec >= firstSec && timeSec <= lastSec) {
    for (let index = 0; index < candles.length; index += 1) {
      if (candleTimeSec(candles[index]) === timeSec) {
        return index;
      }
    }
  }
  return 0;
}

function remapOutOfRangeTime(
  timeSec: number,
  candles: OhlcCandle[],
  span: PatternTimeSpan,
  viewport?: PatternBarViewport,
): UTCTimestamp | null {
  const spanStart = normalizeToUnixSeconds(span.startTime);
  const spanEnd = normalizeToUnixSeconds(span.endTime);
  if (spanEnd <= spanStart) {
    return null;
  }
  const ratio = (timeSec - spanStart) / (spanEnd - spanStart);
  const clampedRatio = Math.max(0, Math.min(1, ratio));
  const barCount = viewport?.barCount ?? candles.length;
  const idx = Math.round(clampedRatio * Math.max(0, barCount - 1));
  const candleIndex = resolvePatternBarIndex(idx, candles, viewport);
  return candleIndexToTimestamp(candles, candleIndex);
}

/** Maps vision bar indices or unix times onto candle timestamps for pattern overlays. */
export function resolvePatternChartTime(
  time: number,
  candles: OhlcCandle[],
  span?: PatternTimeSpan,
  viewport?: PatternBarViewport,
): UTCTimestamp | null {
  if (!Number.isFinite(time) || candles.length === 0) {
    return null;
  }

  if (time < 1e9) {
    const index = resolvePatternBarIndex(time, candles, viewport);
    return candleIndexToTimestamp(candles, index);
  }

  const timeSec = normalizeToUnixSeconds(time);
  const firstSec = candleTimeSec(candles[0]);
  const lastSec = candleTimeSec(candles[candles.length - 1]);
  if (timeSec >= firstSec && timeSec <= lastSec) {
    return timeSec as UTCTimestamp;
  }

  if (span) {
    return remapOutOfRangeTime(timeSec, candles, span, viewport);
  }

  return null;
}
