// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { LineSeries, type IChartApi, type ISeriesApi } from 'lightweight-charts';
import { MACD_LINE_COLOR, TP_DOWN, TP_UP } from '../../constants/colors';
import {
  ADX_LINE_COLOR,
  ATR_LINE_COLOR,
  PVI_COLOR,
  VWAP_LINE_COLOR,
} from '../../constants/indicator.constants';
import type { OhlcCandle } from '../load/chart.service';
import {
  buildAdxSeriesData,
  buildAtrLineData,
  buildBreakoutLineData,
  buildNviPviSeriesData,
  buildVwapLineData,
} from '../indicators/indicator-data.util';
import type { MainSeriesLike } from './types';

export interface AtrRecipeRefs {
  lineSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates atr series. */
export function createAtrSeries(chart: IChartApi): AtrRecipeRefs {
  const lineSeries = chart.addSeries(LineSeries, {
    color: ATR_LINE_COLOR,
    lineWidth: 2,
  });
  return { lineSeries, mainSeries: lineSeries };
}

/** Sets atr data. */
export function setAtrData(refs: AtrRecipeRefs, candles: OhlcCandle[]): void {
  refs.lineSeries.setData(buildAtrLineData(candles));
}

export interface AdxRecipeRefs {
  adxSeries: ISeriesApi<'Line'>;
  plusDiSeries: ISeriesApi<'Line'>;
  minusDiSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates adx series. */
export function createAdxSeries(chart: IChartApi): AdxRecipeRefs {
  const adxSeries = chart.addSeries(LineSeries, {
    color: ADX_LINE_COLOR,
    lineWidth: 2,
  });
  const plusDiSeries = chart.addSeries(LineSeries, {
    color: TP_UP,
    lineWidth: 1,
  });
  const minusDiSeries = chart.addSeries(LineSeries, {
    color: TP_DOWN,
    lineWidth: 1,
  });
  return {
    adxSeries,
    plusDiSeries,
    minusDiSeries,
    mainSeries: adxSeries,
  };
}

/** Sets adx data. */
export function setAdxData(refs: AdxRecipeRefs, candles: OhlcCandle[]): void {
  const { adx, plusDi, minusDi } = buildAdxSeriesData(candles);
  refs.adxSeries.setData(adx);
  refs.plusDiSeries.setData(plusDi);
  refs.minusDiSeries.setData(minusDi);
}

export interface BreakoutRecipeRefs {
  lineSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates breakout series. */
export function createBreakoutSeries(chart: IChartApi): BreakoutRecipeRefs {
  const lineSeries = chart.addSeries(LineSeries, {
    color: MACD_LINE_COLOR,
    lineWidth: 2,
  });
  return { lineSeries, mainSeries: lineSeries };
}

/** Sets breakout data. */
export function setBreakoutData(
  refs: BreakoutRecipeRefs,
  candles: OhlcCandle[],
): void {
  refs.lineSeries.setData(buildBreakoutLineData(candles, 20, 5));
}

export interface VwapRecipeRefs {
  lineSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates vwap series. */
export function createVwapSeries(chart: IChartApi): VwapRecipeRefs {
  const lineSeries = chart.addSeries(LineSeries, {
    color: VWAP_LINE_COLOR,
    lineWidth: 2,
  });
  return { lineSeries, mainSeries: lineSeries };
}

/** Sets vwap data. */
export function setVwapData(refs: VwapRecipeRefs, candles: OhlcCandle[]): void {
  const data = buildVwapLineData(candles);
  if (data.length > 0) {
    refs.lineSeries.setData(data);
  }
}

export interface NviPviRecipeRefs {
  nviSeries: ISeriesApi<'Line'>;
  pviSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates nvi pvi series. */
export function createNviPviSeries(chart: IChartApi): NviPviRecipeRefs {
  const nviSeries = chart.addSeries(LineSeries, {
    color: TP_UP,
    lineWidth: 2,
  });
  const pviSeries = chart.addSeries(LineSeries, {
    color: PVI_COLOR,
    lineWidth: 2,
  });
  return { nviSeries, pviSeries, mainSeries: nviSeries };
}

/** Sets nvi pvi data. */
export function setNviPviData(
  refs: NviPviRecipeRefs,
  candles: OhlcCandle[],
): void {
  const { nvi, pvi } = buildNviPviSeriesData(candles);
  refs.nviSeries.setData(nvi);
  refs.pviSeries.setData(pvi);
}
