// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { LineSeries, type IChartApi, type ISeriesApi } from 'lightweight-charts';
import {
  CMF_LINE_COLOR,
  EOM_LINE_COLOR,
  MFI_SCALE_MIN,
  MFI_SCALE_MAX,
  RSI_SCALE_MAX,
  RSI_SCALE_MIN,
  RSI_LINE_COLOR,
  MFI_LINE_COLOR,
  STOCH_RSI_COLOR_D,
  STOCH_RSI_COLOR_K,
  STOCH_RSI_SCALE_MAX,
  STOCH_RSI_SCALE_MIN,
  WT_SCALE_MAX,
  WT_SCALE_MIN,
  WT_COLOR_WT1,
  WT_COLOR_WT2,
} from '../../constants/indicator.constants';
import type { OhlcCandle } from '../load/chart.service';
import {
  buildCipherBSeriesData,
  buildCmfLineData,
  buildEomLineData,
  buildMfiLineData,
  buildRsiLineData,
  buildStochRsiSeriesData,
} from '../indicators/indicator-data.util';
import type { MainSeriesLike } from './types';

const RSI_AUTOSCALE = () => ({
  priceRange: { minValue: RSI_SCALE_MIN, maxValue: RSI_SCALE_MAX },
});

export interface RsiRecipeRefs {
  lineSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates rsi series. */
export function createRsiSeries(chart: IChartApi): RsiRecipeRefs {
  const lineSeries = chart.addSeries(LineSeries, {
    color: RSI_LINE_COLOR,
    lineWidth: 2,
    autoscaleInfoProvider: RSI_AUTOSCALE,
  });
  return { lineSeries, mainSeries: lineSeries };
}

/** Sets rsi data. */
export function setRsiData(refs: RsiRecipeRefs, candles: OhlcCandle[]): void {
  const data = buildRsiLineData(candles);
  refs.lineSeries.setData(data);
}

/** Updates or appends the last RSI point without rebuilding the full series. */
export function updateRsiLastBar(
  refs: RsiRecipeRefs,
  candles: OhlcCandle[],
): void {
  if (candles.length === 0) {
    return;
  }
  const data = buildRsiLineData(candles);
  const last = data[data.length - 1];
  refs.lineSeries.update(last);
}

const MFI_AUTOSCALE = () => ({
  priceRange: { minValue: MFI_SCALE_MIN, maxValue: MFI_SCALE_MAX },
});

export interface MfiRecipeRefs {
  lineSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates mfi series. */
export function createMfiSeries(chart: IChartApi): MfiRecipeRefs {
  const lineSeries = chart.addSeries(LineSeries, {
    color: MFI_LINE_COLOR,
    lineWidth: 2,
    autoscaleInfoProvider: MFI_AUTOSCALE,
  });
  return { lineSeries, mainSeries: lineSeries };
}

/** Sets mfi data. */
export function setMfiData(refs: MfiRecipeRefs, candles: OhlcCandle[]): void {
  const data = buildMfiLineData(candles);
  refs.lineSeries.setData(data);
}

/** Updates or appends the last MFI point without rebuilding the full series. */
export function updateMfiLastBar(
  refs: MfiRecipeRefs,
  candles: OhlcCandle[],
): void {
  if (candles.length === 0) {
    return;
  }
  const data = buildMfiLineData(candles);
  const last = data[data.length - 1];
  refs.lineSeries.update(last);
}

const STOCH_RSI_AUTOSCALE = () => ({
  priceRange: {
    minValue: STOCH_RSI_SCALE_MIN,
    maxValue: STOCH_RSI_SCALE_MAX,
  },
});

export interface StochRsiRecipeRefs {
  kSeries: ISeriesApi<'Line'>;
  dSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates stoch rsi series. */
export function createStochRsiSeries(chart: IChartApi): StochRsiRecipeRefs {
  const kSeries = chart.addSeries(LineSeries, {
    color: STOCH_RSI_COLOR_K,
    lineWidth: 2,
    autoscaleInfoProvider: STOCH_RSI_AUTOSCALE,
  });
  const dSeries = chart.addSeries(LineSeries, {
    color: STOCH_RSI_COLOR_D,
    lineWidth: 2,
    autoscaleInfoProvider: STOCH_RSI_AUTOSCALE,
  });
  return { kSeries, dSeries, mainSeries: kSeries };
}

/** Sets stoch rsi data. */
export function setStochRsiData(
  refs: StochRsiRecipeRefs,
  candles: OhlcCandle[],
): void {
  const { k: dataK, d: dataD } = buildStochRsiSeriesData(candles);
  refs.kSeries.setData(dataK);
  refs.dSeries.setData(dataD);
}

const WT_AUTOSCALE = () => ({
  priceRange: { minValue: WT_SCALE_MIN, maxValue: WT_SCALE_MAX },
});

export interface CipherBRecipeRefs {
  wt1Series: ISeriesApi<'Line'>;
  wt2Series: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates cipher bseries. */
export function createCipherBSeries(chart: IChartApi): CipherBRecipeRefs {
  const wt1Series = chart.addSeries(LineSeries, {
    color: WT_COLOR_WT1,
    lineWidth: 2,
    autoscaleInfoProvider: WT_AUTOSCALE,
  });
  const wt2Series = chart.addSeries(LineSeries, {
    color: WT_COLOR_WT2,
    lineWidth: 2,
    autoscaleInfoProvider: WT_AUTOSCALE,
  });
  return { wt1Series, wt2Series, mainSeries: wt1Series };
}

/** Sets cipher bdata. */
export function setCipherBData(
  refs: CipherBRecipeRefs,
  candles: OhlcCandle[],
): void {
  const { wt1, wt2 } = buildCipherBSeriesData(candles);
  refs.wt1Series.setData(wt1);
  refs.wt2Series.setData(wt2);
}

export interface CmfRecipeRefs {
  lineSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates cmf series. */
export function createCmfSeries(chart: IChartApi): CmfRecipeRefs {
  const lineSeries = chart.addSeries(LineSeries, {
    color: CMF_LINE_COLOR,
    lineWidth: 2,
  });
  return { lineSeries, mainSeries: lineSeries };
}

/** Sets cmf data. */
export function setCmfData(refs: CmfRecipeRefs, candles: OhlcCandle[]): void {
  refs.lineSeries.setData(buildCmfLineData(candles, 20));
}

export interface EomRecipeRefs {
  lineSeries: ISeriesApi<'Line'>;
  mainSeries: MainSeriesLike;
}

/** Creates eom series. */
export function createEomSeries(chart: IChartApi): EomRecipeRefs {
  const lineSeries = chart.addSeries(LineSeries, {
    color: EOM_LINE_COLOR,
    lineWidth: 2,
  });
  return { lineSeries, mainSeries: lineSeries };
}

/** Sets eom data. */
export function setEomData(refs: EomRecipeRefs, candles: OhlcCandle[]): void {
  refs.lineSeries.setData(buildEomLineData(candles, 14));
}
