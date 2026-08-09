// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  CandlestickSeries,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
} from 'lightweight-charts';
import {
  MACD_LINE_COLOR,
  PRICE_EMA_LINE_COLOR,
  TP_DOWN,
  TP_UP,
} from '../../constants/colors';
import {
  PRICE_EMA_PERIOD,
  PRICE_SMA_PERIOD,
} from '../../constants/indicator.constants';
import type { OhlcCandle } from '../load/chart.service';
import { PriceCandleMode } from '../../types/center-chart.types';
import {
  getCachedHeikinAshiCandlestickData,
  getCachedHeikinAshiLastBar,
} from '../price/heikin-ashi-series.cache';
import {
  buildPriceCandlestickData,
  computeEmaForCloses,
  computeSmaForCloses,
} from '../indicators/indicator-data.util';
import type { MainSeriesLike } from './types';

/** Candlestick options shared by price and priceMa. */
export const CANDLESTICK_OPTIONS = {
  upColor: TP_UP,
  downColor: TP_DOWN,
  borderDownColor: TP_DOWN,
  borderUpColor: TP_UP,
  wickVisible: true,
  borderVisible: true,
  lastValueVisible: true,
  priceLineVisible: true,
  priceLineColor: TP_DOWN,
} as const;

export interface PriceRecipeRefs {
  candlestickSeries: ISeriesApi<'Candlestick'>;
  mainSeries: MainSeriesLike;
}

/** Creates price series. */
export function createPriceSeries(chart: IChartApi): PriceRecipeRefs {
  const candlestickSeries = chart.addSeries(
    CandlestickSeries,
    CANDLESTICK_OPTIONS,
  );
  return { candlestickSeries, mainSeries: candlestickSeries };
}

/** Sets price data. */
export function setPriceData(
  refs: PriceRecipeRefs,
  candles: OhlcCandle[],
  mode: PriceCandleMode,
): void {
  if (mode === PriceCandleMode.HeikinAshi) {
    refs.candlestickSeries.setData([
      ...getCachedHeikinAshiCandlestickData(candles),
    ]);
    return;
  }
  refs.candlestickSeries.setData([...buildPriceCandlestickData(candles, mode)]);
}

/** Updates or appends the last candle without rebuilding the full series. */
export function updatePriceLastBar(
  refs: PriceRecipeRefs,
  candles: OhlcCandle[],
  mode: PriceCandleMode,
): void {
  if (candles.length === 0) {
    return;
  }
  if (mode === PriceCandleMode.HeikinAshi) {
    const last = getCachedHeikinAshiLastBar(candles);
    if (!last) {
      return;
    }
    refs.candlestickSeries.update(last);
    return;
  }
  const data = buildPriceCandlestickData(candles, mode);
  const last = data[data.length - 1];
  if (!last) {
    return;
  }
  refs.candlestickSeries.update(last);
}

export interface PriceMaRecipeRefs {
  candlestickSeries: ISeriesApi<'Candlestick'>;
  smaSeries: ISeriesApi<'Line'>;
  emaSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates price ma series. */
export function createPriceMaSeries(chart: IChartApi): PriceMaRecipeRefs {
  const candlestickSeries = chart.addSeries(
    CandlestickSeries,
    CANDLESTICK_OPTIONS,
  );
  const smaSeries = chart.addSeries(LineSeries, {
    color: MACD_LINE_COLOR,
    lineWidth: 1,
    lastValueVisible: true,
    priceLineVisible: false,
  });
  const emaSeries = chart.addSeries(LineSeries, {
    color: PRICE_EMA_LINE_COLOR,
    lineWidth: 1,
    lastValueVisible: true,
    priceLineVisible: false,
  });
  return {
    candlestickSeries,
    smaSeries,
    emaSeries,
    mainSeries: candlestickSeries,
  };
}

/** Sets price ma data. */
export function setPriceMaData(
  refs: PriceMaRecipeRefs,
  candles: OhlcCandle[],
): void {
  const haData = getCachedHeikinAshiCandlestickData(candles);
  refs.candlestickSeries.setData(haData);
  const closes = candles.map((c) => c.close);
  const sma = computeSmaForCloses(closes, candles, PRICE_SMA_PERIOD);
  const ema = computeEmaForCloses(closes, candles, PRICE_EMA_PERIOD);
  refs.smaSeries.setData(sma);
  refs.emaSeries.setData(ema);
}
