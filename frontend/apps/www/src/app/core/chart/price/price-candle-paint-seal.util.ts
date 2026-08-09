// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { CandlestickData, UTCTimestamp } from 'lightweight-charts';
import { PriceCandleMode } from '../../types/center-chart.types';

/** Paint seal fingerprint for Candles / Heikin Ashi series data. */
export type PriceCandlePaintSeal = {
  mode: PriceCandleMode.Candles | PriceCandleMode.HeikinAshi;
  event: 'candle_paint_seal' | 'ah_paint_seal';
  candleCount: number;
  seriesLength: number;
  wickHigh: number;
  wickLow: number;
  bodyHigh: number;
  bodyLow: number;
  upCount: number;
  downCount: number;
  flatCount: number;
  firstTime: number | null;
  lastTime: number | null;
  scaleYFrom: number | null;
  scaleYTo: number | null;
  scaleYSpan: number | null;
  yCoversWicks: boolean;
};

type ScaleYRange = { from: number; to: number } | null;

type CandlePoint = Pick<
  CandlestickData<UTCTimestamp>,
  'open' | 'high' | 'low' | 'close' | 'time'
>;

/** Builds a paint seal from series OHLC points and optional live Y range. */
export function buildPriceCandlePaintSeal(
  mode: PriceCandleMode.Candles | PriceCandleMode.HeikinAshi,
  points: readonly CandlePoint[],
  scaleY: ScaleYRange = null,
): PriceCandlePaintSeal {
  let wickHigh = Number.NEGATIVE_INFINITY;
  let wickLow = Number.POSITIVE_INFINITY;
  let bodyHigh = Number.NEGATIVE_INFINITY;
  let bodyLow = Number.POSITIVE_INFINITY;
  let upCount = 0;
  let downCount = 0;
  let flatCount = 0;

  for (const point of points) {
    wickHigh = Math.max(wickHigh, point.high);
    wickLow = Math.min(wickLow, point.low);
    bodyHigh = Math.max(bodyHigh, point.open, point.close);
    bodyLow = Math.min(bodyLow, point.open, point.close);
    if (point.close > point.open) {
      upCount += 1;
    } else if (point.close < point.open) {
      downCount += 1;
    } else {
      flatCount += 1;
    }
  }

  const empty = points.length === 0;
  const scaleYFrom = scaleY?.from ?? null;
  const scaleYTo = scaleY?.to ?? null;
  const scaleYSpan =
    scaleYFrom != null && scaleYTo != null ? scaleYTo - scaleYFrom : null;
  const yCoversWicks =
    !empty &&
    scaleYFrom != null &&
    scaleYTo != null &&
    scaleYFrom <= wickLow + 1e-9 &&
    scaleYTo >= wickHigh - 1e-9;

  const first = points[0];
  const last = points[points.length - 1];

  return {
    mode,
    event:
      mode === PriceCandleMode.HeikinAshi
        ? 'ah_paint_seal'
        : 'candle_paint_seal',
    candleCount: points.length,
    seriesLength: points.length,
    wickHigh: empty ? 0 : wickHigh,
    wickLow: empty ? 0 : wickLow,
    bodyHigh: empty ? 0 : bodyHigh,
    bodyLow: empty ? 0 : bodyLow,
    upCount,
    downCount,
    flatCount,
    firstTime: first ? Number(first.time) : null,
    lastTime: last ? Number(last.time) : null,
    scaleYFrom,
    scaleYTo,
    scaleYSpan,
    yCoversWicks,
  };
}
