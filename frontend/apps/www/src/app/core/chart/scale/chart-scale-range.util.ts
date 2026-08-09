// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../load/chart.service';
import {
  DEFAULT_PRICE_CANDLE_MODE,
  PriceCandleMode,
} from '../../types/center-chart.types';
import {
  PRICE_EMA_PERIOD,
  PRICE_SMA_PERIOD,
  VOLUME_MA_PERIOD,
} from '../../constants/indicator.constants';
import {
  buildHeikinAshiCandlestickData,
  buildPriceCandlestickData,
  buildMfiLineData,
  buildRsiLineData,
  buildVolumeSmaLineData,
  computeEmaForCloses,
  computeSmaForCloses,
} from '../indicators/indicator-data.util';

export interface MinMax {
  min: number;
  max: number;
}

/**
 * Min/max of price candlestick data in the candle index range [iFrom, iTo].
 */
export function getPriceChartMinMaxInRange(
  candles: OhlcCandle[],
  iFrom: number,
  iTo: number,
  mode: PriceCandleMode = DEFAULT_PRICE_CANDLE_MODE,
): MinMax {
  const data = buildPriceCandlestickData(candles, mode);
  const slice = data.slice(iFrom, iTo + 1);
  if (slice.length === 0) return { min: 0, max: 0 };
  const lows: number[] = [];
  const highs: number[] = [];
  for (const bar of slice) {
    if ('low' in bar && typeof bar.low === 'number') lows.push(bar.low);
    if ('high' in bar && typeof bar.high === 'number') highs.push(bar.high);
  }
  if (lows.length === 0 || highs.length === 0) return { min: 0, max: 0 };
  return {
    min: Math.min(...lows),
    max: Math.max(...highs),
  };
}

/**
 * Min/max of Heikin Ashi + SMA + EMA in the candle index range [iFrom, iTo].
 */
export function getPriceMaChartMinMaxInRange(
  candles: OhlcCandle[],
  iFrom: number,
  iTo: number,
): MinMax {
  const haData = buildHeikinAshiCandlestickData(candles);
  const closes = candles.map((c) => c.close);
  const sma = computeSmaForCloses(closes, candles, PRICE_SMA_PERIOD);
  const ema = computeEmaForCloses(closes, candles, PRICE_EMA_PERIOD);
  const sliceHa = haData.slice(iFrom, iTo + 1);
  const smaStart = Math.max(0, iFrom - PRICE_SMA_PERIOD + 1);
  const smaEnd = Math.min(sma.length - 1, iTo - PRICE_SMA_PERIOD + 1);
  const sliceSma = smaEnd >= smaStart ? sma.slice(smaStart, smaEnd + 1) : [];
  const sliceEma = ema.slice(iFrom, iTo + 1);
  const lows = [
    ...sliceHa.map((d) => d.low),
    ...sliceSma.map((d) => d.value),
    ...sliceEma.map((d) => d.value),
  ];
  const highs = [
    ...sliceHa.map((d) => d.high),
    ...sliceSma.map((d) => d.value),
    ...sliceEma.map((d) => d.value),
  ];
  if (lows.length === 0) return { min: 0, max: 0 };
  return {
    min: Math.min(...lows),
    max: Math.max(...highs),
  };
}

/**
 * Min/max of volume and volume SMA in the candle index range [iFrom, iTo]. Min is 0.
 */
export function getVolumeChartMinMaxInRange(
  candles: OhlcCandle[],
  iFrom: number,
  iTo: number,
): MinMax {
  const slice = candles.slice(iFrom, iTo + 1);
  const volMa = buildVolumeSmaLineData(candles, VOLUME_MA_PERIOD);
  const volMaInRange = volMa.filter(
    (_, i) =>
      i + VOLUME_MA_PERIOD - 1 >= iFrom && i + VOLUME_MA_PERIOD - 1 <= iTo,
  );
  const volMax =
    slice.length === 0 && volMaInRange.length === 0
      ? 0
      : Math.max(
          ...slice.map((c) => c.volume),
          ...volMaInRange.map((d) => d.value),
        );
  return { min: 0, max: volMax };
}

/**
 * Maps a time range (seconds) to candle indices (inclusive). Returns null if no candles in range.
 */
export function timeRangeToCandleIndices(
  candles: OhlcCandle[],
  fromSec: number,
  toSec: number,
): { iFrom: number; iTo: number } | null {
  if (candles.length === 0) return null;
  const fromMs = fromSec * 1000;
  const toMs = toSec * 1000;
  let iFrom = 0;
  while (iFrom < candles.length && candles[iFrom].open_time < fromMs) {
    iFrom += 1;
  }
  let iTo = candles.length - 1;
  while (iTo >= 0 && candles[iTo].open_time > toMs) {
    iTo -= 1;
  }
  if (iFrom > iTo) return null;
  return { iFrom, iTo };
}

/** Chart types that use price/volume scale min-max from chart-scale-range.util. */
export type PriceVolumeChartType = 'price' | 'priceMa' | 'volume';

/** Chart types supported for export scale adapter (price/volume + RSI/MFI). */
export type ExportChartScaleType = PriceVolumeChartType | 'rsi' | 'mfi';

function getRsiChartMinMaxInRange(
  candles: OhlcCandle[],
  iFrom: number,
  iTo: number,
): MinMax {
  const data = buildRsiLineData(candles);
  const slice = data.slice(iFrom, iTo + 1).map((d) => d.value);
  if (slice.length === 0) return { min: 0, max: 100 };
  return { min: Math.min(...slice), max: Math.max(...slice) };
}

function getMfiChartMinMaxInRange(
  candles: OhlcCandle[],
  iFrom: number,
  iTo: number,
): MinMax {
  const data = buildMfiLineData(candles);
  const slice = data.slice(iFrom, iTo + 1).map((d) => d.value);
  if (slice.length === 0) return { min: 0, max: 100 };
  return { min: Math.min(...slice), max: Math.max(...slice) };
}

/** Min/max for export chart types over candle indices [iFrom, iTo]. */
export function getMinMaxInRangeForExport(
  chartType: ExportChartScaleType,
  candles: OhlcCandle[],
  iFrom: number,
  iTo: number,
): MinMax {
  switch (chartType) {
    case 'price':
      return getPriceChartMinMaxInRange(candles, iFrom, iTo);
    case 'priceMa':
      return getPriceMaChartMinMaxInRange(candles, iFrom, iTo);
    case 'volume':
      return getVolumeChartMinMaxInRange(candles, iFrom, iTo);
    case 'rsi':
      return getRsiChartMinMaxInRange(candles, iFrom, iTo);
    case 'mfi':
      return getMfiChartMinMaxInRange(candles, iFrom, iTo);
  }
}
