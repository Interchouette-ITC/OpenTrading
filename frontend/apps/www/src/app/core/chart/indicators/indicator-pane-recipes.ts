// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { LineStyle } from 'lightweight-charts';
import {
  INDICATOR_MID_LEVEL,
  INDICATOR_OVERBOUGHT_LEVEL,
} from '../../constants/chart.constants';
import {
  CHART_REF_LINE_COLOR,
  CHART_REF_LINE_MID_COLOR,
} from '../../constants/colors';
import {
  MFI_SCALE_MAX,
  MFI_SCALE_MIN,
  MFI_ZONE_HIGH,
  MFI_ZONE_LOW,
  RSI_SCALE_MAX,
  RSI_SCALE_MIN,
  RSI_ZONE_HIGH,
  RSI_ZONE_LOW,
  STOCH_RSI_SCALE_MAX,
  STOCH_RSI_SCALE_MIN,
  STOCH_RSI_ZONE_HIGH,
  STOCH_RSI_ZONE_LOW,
  WT_SCALE_MAX,
  WT_SCALE_MIN,
  WT_ZONE_HIGH,
  WT_ZONE_LOW,
} from '../../constants/indicator.constants';
import {
  buildAdxSeriesData,
  buildAtrLineData,
  buildBollingerBands,
  buildBreakoutLineData,
  buildCipherBSeriesData,
  buildCmfLineData,
  buildCumulativeVolumeSeriesData,
  buildEomLineData,
  buildMacdSeriesData,
  buildMfiLineData,
  buildNviPviSeriesData,
  buildRsiLineData,
  buildStochRsiSeriesData,
  buildVwapLineData,
} from './indicator-data.util';
import { macdPeriodsForInterval } from './macd-periods.util';
import {
  getVolumeChartMinMaxInRange,
  timeRangeToCandleIndices,
} from '../scale/chart-scale-range.util';
import { attachIndicatorZoneBand } from './indicator-zone-band-primitive';
import {
  createAdxSeries,
  createAtrSeries,
  createBollingerSeries,
  createBreakoutSeries,
  createCipherBSeries,
  createCmfSeries,
  createCumulativeVolumeSeries,
  createEomSeries,
  createMacdSeries,
  createMfiSeries,
  createNviPviSeries,
  createRsiSeries,
  createStochRsiSeries,
  createVolumeSeries,
  createVwapSeries,
  setAdxData,
  setAtrData,
  setBollingerData,
  setBreakoutData,
  setCipherBData,
  setCmfData,
  setCumulativeVolumeData,
  setEomData,
  setMacdData,
  setMfiData,
  setNviPviData,
  setRsiData,
  setStochRsiData,
  setVolumeData,
  setVwapData,
  updateMacdLastBar,
  updateMfiLastBar,
  updateRsiLastBar,
  updateVolumeLastBar,
  type AdxRecipeRefs,
  type AtrRecipeRefs,
  type BollingerRecipeRefs,
  type BreakoutRecipeRefs,
  type CipherBRecipeRefs,
  type CmfRecipeRefs,
  type CumulativeVolumeRecipeRefs,
  type EomRecipeRefs,
  type MacdRecipeRefs,
  type MfiRecipeRefs,
  type NviPviRecipeRefs,
  type RsiRecipeRefs,
  type StochRsiRecipeRefs,
  type VolumeRecipeRefs,
  type VwapRecipeRefs,
} from '../recipes';
import type { IndicatorPaneRecipe } from './indicator-pane-recipe';
import { filterByTimeRange, minMaxClamped, minMaxOf } from './indicator-minmax';

type ValuePoint = { time: number; value: number };

const dashedRefLine = {
  lineStyle: LineStyle.Dashed,
  lineWidth: 2 as const,
  color: CHART_REF_LINE_COLOR,
  axisLabelVisible: false,
};

const midRefLine = {
  lineStyle: LineStyle.Dashed,
  lineWidth: 2 as const,
  color: CHART_REF_LINE_MID_COLOR,
  axisLabelVisible: false,
};

function patchOrPushLast(
  prev: ValuePoint[],
  lastPoint: ValuePoint,
  sameLength: boolean,
): ValuePoint[] {
  const next = prev.slice();
  if (next.length > 0 && sameLength) {
    next[next.length - 1] = lastPoint;
  } else {
    next.push(lastPoint);
  }
  return next;
}

export const RSI_INDICATOR_RECIPE: IndicatorPaneRecipe<
  RsiRecipeRefs,
  ValuePoint
> = {
  pane: 'rsi',
  chartKey: 'rsi',
  skipIdenticalFingerprint: true,
  createSeries: (chart) => createRsiSeries(chart),
  afterCreateSeries: (refs) =>
    attachIndicatorZoneBand(refs.lineSeries, RSI_ZONE_LOW, RSI_ZONE_HIGH),
  getMainSeries: (refs) => refs.lineSeries,
  getSeriesLength: (refs) => refs.lineSeries.data()?.length ?? null,
  setFullData: (refs, candles) => {
    setRsiData(refs, candles);
    return buildRsiLineData(candles).map((d) => ({
      time: d.time,
      value: d.value,
    }));
  },
  tryIncremental: (refs, candles, prevCandles, prevLastData) => {
    updateRsiLastBar(refs, candles);
    const data = buildRsiLineData(candles);
    const last = data[data.length - 1];
    return patchOrPushLast(
      prevLastData,
      { time: last.time, value: last.value },
      candles.length === prevCandles.length,
    );
  },
  afterFirstFullApply: (refs) => {
    refs.lineSeries.createPriceLine({ price: RSI_ZONE_HIGH, ...dashedRefLine });
    refs.lineSeries.createPriceLine({ price: RSI_ZONE_LOW, ...dashedRefLine });
    refs.lineSeries.createPriceLine({
      price: INDICATOR_MID_LEVEL,
      ...midRefLine,
    });
  },
  getFullMinMax: (lastData) =>
    minMaxClamped(
      lastData.map((d) => d.value),
      RSI_SCALE_MIN,
      RSI_SCALE_MAX,
    ),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) => {
    const inRange = filterByTimeRange(lastData, fromSec, toSec);
    if (inRange.length === 0) return { min: RSI_SCALE_MIN, max: RSI_SCALE_MAX };
    return minMaxOf(inRange.map((d) => d.value));
  },
  hasScaleData: (lastData) => lastData.length > 0,
};

export const MFI_INDICATOR_RECIPE: IndicatorPaneRecipe<
  MfiRecipeRefs,
  ValuePoint
> = {
  pane: 'mfi',
  chartKey: 'mfi',
  skipIdenticalFingerprint: true,
  createSeries: (chart) => createMfiSeries(chart),
  afterCreateSeries: (refs) =>
    attachIndicatorZoneBand(refs.lineSeries, MFI_ZONE_LOW, MFI_ZONE_HIGH),
  getMainSeries: (refs) => refs.lineSeries,
  getSeriesLength: (refs) => refs.lineSeries.data()?.length ?? null,
  setFullData: (refs, candles) => {
    setMfiData(refs, candles);
    return buildMfiLineData(candles).map((d) => ({
      time: d.time,
      value: d.value,
    }));
  },
  tryIncremental: (refs, candles, prevCandles, prevLastData) => {
    updateMfiLastBar(refs, candles);
    const data = buildMfiLineData(candles);
    const last = data[data.length - 1];
    return patchOrPushLast(
      prevLastData,
      { time: last.time, value: last.value },
      candles.length === prevCandles.length,
    );
  },
  afterFirstFullApply: (refs) => {
    refs.lineSeries.createPriceLine({
      price: INDICATOR_OVERBOUGHT_LEVEL,
      ...dashedRefLine,
    });
    refs.lineSeries.createPriceLine({ price: MFI_ZONE_LOW, ...dashedRefLine });
    refs.lineSeries.createPriceLine({
      price: INDICATOR_MID_LEVEL,
      ...midRefLine,
    });
  },
  getFullMinMax: (lastData) =>
    minMaxClamped(
      lastData.map((d) => d.value),
      MFI_SCALE_MIN,
      MFI_SCALE_MAX,
    ),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) => {
    const inRange = filterByTimeRange(lastData, fromSec, toSec);
    if (inRange.length === 0) return { min: MFI_SCALE_MIN, max: MFI_SCALE_MAX };
    return minMaxOf(inRange.map((d) => d.value));
  },
  hasScaleData: (lastData) => lastData.length > 0,
};

type StochPoint = { time: number; k: number; d: number };

export const STOCH_RSI_INDICATOR_RECIPE: IndicatorPaneRecipe<
  StochRsiRecipeRefs,
  StochPoint
> = {
  pane: 'stoch',
  chartKey: 'stochRsi',
  createSeries: (chart) => createStochRsiSeries(chart),
  afterCreateSeries: (refs) =>
    attachIndicatorZoneBand(
      refs.kSeries,
      STOCH_RSI_ZONE_LOW,
      STOCH_RSI_ZONE_HIGH,
    ),
  getMainSeries: (refs) => refs.kSeries,
  setFullData: (refs, candles) => {
    setStochRsiData(refs, candles);
    const { k: dataK, d: dataD } = buildStochRsiSeriesData(candles);
    return dataK.map((d, i) => ({
      time: d.time as number,
      k: Number.isFinite(d.value) ? (d.value as number) : 0,
      d: Number.isFinite(dataD[i]?.value) ? (dataD[i].value as number) : 0,
    }));
  },
  afterFirstFullApply: (refs) => {
    refs.dSeries.createPriceLine({
      price: STOCH_RSI_ZONE_HIGH,
      ...dashedRefLine,
    });
    refs.dSeries.createPriceLine({
      price: STOCH_RSI_ZONE_LOW,
      ...dashedRefLine,
    });
    refs.dSeries.createPriceLine({ price: INDICATOR_MID_LEVEL, ...midRefLine });
  },
  getFullMinMax: (lastData) =>
    minMaxClamped(
      lastData.flatMap((d) => [d.k, d.d]),
      STOCH_RSI_SCALE_MIN,
      STOCH_RSI_SCALE_MAX,
    ),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) => {
    const inRange = filterByTimeRange(lastData, fromSec, toSec);
    if (inRange.length === 0) {
      return { min: STOCH_RSI_SCALE_MIN, max: STOCH_RSI_SCALE_MAX };
    }
    return minMaxOf(inRange.flatMap((d) => [d.k, d.d]));
  },
  hasScaleData: (lastData) => lastData.length > 0,
};

type BollingerPoint = {
  time: number;
  upper: number;
  middle: number;
  lower: number;
};

export const BOLLINGER_INDICATOR_RECIPE: IndicatorPaneRecipe<
  BollingerRecipeRefs,
  BollingerPoint
> = {
  pane: 'bollinger',
  chartKey: 'bollinger',
  createSeries: (chart) => createBollingerSeries(chart),
  getMainSeries: (refs) => refs.middleSeries,
  setFullData: (refs, candles) => {
    setBollingerData(refs, candles);
    const { upper, middle, lower } = buildBollingerBands(candles);
    const times = upper.map((d) => d.time as number);
    return times.map((time, i) => ({
      time,
      upper: upper[i]?.value ?? 0,
      middle: middle[i]?.value ?? 0,
      lower: lower[i]?.value ?? 0,
    }));
  },
  getFullMinMax: (lastData) => {
    if (lastData.length === 0) return { min: 0, max: 0 };
    const vals = lastData
      .flatMap((d) => [d.upper, d.middle, d.lower])
      .filter((v) => Number.isFinite(v));
    if (vals.length === 0) return { min: 0, max: 0 };
    return minMaxOf(vals);
  },
  getMinMaxInRange: (lastData, _c, fromSec, toSec) => {
    const inRange = filterByTimeRange(lastData, fromSec, toSec);
    if (inRange.length === 0) return { min: 0, max: 0 };
    const vals = inRange
      .flatMap((d) => [d.upper, d.middle, d.lower])
      .filter((v) => Number.isFinite(v));
    if (vals.length === 0) return { min: 0, max: 0 };
    return minMaxOf(vals);
  },
  hasScaleData: (lastData) => lastData.length > 0,
};

export const ATR_INDICATOR_RECIPE: IndicatorPaneRecipe<
  AtrRecipeRefs,
  ValuePoint
> = {
  pane: 'atr',
  chartKey: 'atr',
  createSeries: (chart) => createAtrSeries(chart),
  getMainSeries: (refs) => refs.lineSeries,
  setFullData: (refs, candles) => {
    setAtrData(refs, candles);
    return buildAtrLineData(candles).map((d) => ({
      time: d.time,
      value: d.value,
    }));
  },
  getFullMinMax: (lastData) => minMaxOf(lastData.map((d) => d.value)),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) =>
    minMaxOf(filterByTimeRange(lastData, fromSec, toSec).map((d) => d.value)),
  hasScaleData: (lastData) => lastData.length > 0,
};

type MacdPoint = {
  time: number;
  histogram: number;
  macd: number;
  signal: number;
};

export const MACD_INDICATOR_RECIPE: IndicatorPaneRecipe<
  MacdRecipeRefs,
  MacdPoint
> = {
  pane: 'macd',
  chartKey: 'macd',
  usesInterval: true,
  skipIdenticalFingerprint: true,
  createSeries: (chart, interval) => createMacdSeries(chart, interval),
  getMainSeries: (refs) => refs.histogramSeries,
  getSeriesLength: (refs) => refs.histogramSeries.data()?.length ?? null,
  setFullData: (refs, candles, interval) => {
    setMacdData(refs, candles, interval);
    const { fast, slow, signal } = macdPeriodsForInterval(interval);
    const macdData = buildMacdSeriesData(candles, fast, slow, signal);
    return macdData.histogram.map((p, i) => ({
      time: p.time,
      histogram: p.value,
      macd: macdData.macd[i]?.value ?? 0,
      signal: macdData.signal[i]?.value ?? 0,
    }));
  },
  tryIncremental: (refs, candles, prevCandles, prevLastData, interval) => {
    const prevHistogram =
      prevLastData.length > 0
        ? prevLastData[prevLastData.length - 1].histogram
        : 0;
    updateMacdLastBar(refs, candles, interval, prevHistogram);
    const { fast, slow, signal } = macdPeriodsForInterval(interval);
    const macdData = buildMacdSeriesData(candles, fast, slow, signal);
    const lastIndex = macdData.histogram.length - 1;
    const lastPoint: MacdPoint = {
      time: macdData.histogram[lastIndex].time,
      histogram: macdData.histogram[lastIndex].value,
      macd: macdData.macd[lastIndex]?.value ?? 0,
      signal: macdData.signal[lastIndex]?.value ?? 0,
    };
    const next = prevLastData.slice();
    if (next.length > 0 && candles.length === prevCandles.length) {
      next[next.length - 1] = lastPoint;
    } else {
      next.push(lastPoint);
    }
    return next;
  },
  getFullMinMax: (lastData) => {
    if (lastData.length === 0) return { min: 0, max: 0 };
    let min = Infinity;
    let max = -Infinity;
    for (const p of lastData) {
      min = Math.min(min, p.histogram, p.macd, p.signal);
      max = Math.max(max, p.histogram, p.macd, p.signal);
    }
    return { min, max };
  },
  getMinMaxInRange: (lastData, _c, fromSec, toSec) => {
    const inRange = filterByTimeRange(lastData, fromSec, toSec);
    if (inRange.length === 0) return { min: 0, max: 0 };
    let min = Infinity;
    let max = -Infinity;
    for (const p of inRange) {
      min = Math.min(min, p.histogram, p.macd, p.signal);
      max = Math.max(max, p.histogram, p.macd, p.signal);
    }
    return { min, max };
  },
  hasScaleData: (lastData) => lastData.length > 0,
};

type AdxPoint = {
  time: number;
  adx: number;
  plusDi: number;
  minusDi: number;
};

export const ADX_INDICATOR_RECIPE: IndicatorPaneRecipe<
  AdxRecipeRefs,
  AdxPoint
> = {
  pane: 'adx',
  chartKey: 'adx',
  createSeries: (chart) => createAdxSeries(chart),
  getMainSeries: (refs) => refs.adxSeries,
  setFullData: (refs, candles) => {
    setAdxData(refs, candles);
    const { adx, plusDi, minusDi } = buildAdxSeriesData(candles);
    return adx.map((d, i) => ({
      time: d.time,
      adx: d.value,
      plusDi: plusDi[i]?.value ?? 0,
      minusDi: minusDi[i]?.value ?? 0,
    }));
  },
  getFullMinMax: (lastData) =>
    minMaxOf(lastData.flatMap((d) => [d.adx, d.plusDi, d.minusDi])),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) =>
    minMaxOf(
      filterByTimeRange(lastData, fromSec, toSec).flatMap((d) => [
        d.adx,
        d.plusDi,
        d.minusDi,
      ]),
    ),
  hasScaleData: (lastData) => lastData.length > 0,
};

export const CMF_INDICATOR_RECIPE: IndicatorPaneRecipe<
  CmfRecipeRefs,
  ValuePoint
> = {
  pane: 'cmf',
  chartKey: 'cmf',
  createSeries: (chart) => createCmfSeries(chart),
  getMainSeries: (refs) => refs.lineSeries,
  setFullData: (refs, candles) => {
    setCmfData(refs, candles);
    return buildCmfLineData(candles, 20).map((d) => ({
      time: d.time,
      value: d.value,
    }));
  },
  afterFirstFullApply: (refs) => {
    refs.lineSeries.createPriceLine({ price: 0, ...midRefLine, lineWidth: 2 });
  },
  getFullMinMax: (lastData) => minMaxOf(lastData.map((d) => d.value)),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) =>
    minMaxOf(filterByTimeRange(lastData, fromSec, toSec).map((d) => d.value)),
  hasScaleData: (lastData) => lastData.length > 0,
};

export const BREAKOUT_INDICATOR_RECIPE: IndicatorPaneRecipe<
  BreakoutRecipeRefs,
  ValuePoint
> = {
  pane: 'breakout',
  chartKey: 'breakout',
  createSeries: (chart) => createBreakoutSeries(chart),
  getMainSeries: (refs) => refs.lineSeries,
  setFullData: (refs, candles) => {
    setBreakoutData(refs, candles);
    return buildBreakoutLineData(candles, 20, 5).map((d) => ({
      time: d.time,
      value: d.value,
    }));
  },
  getFullMinMax: (lastData) => minMaxOf(lastData.map((d) => d.value)),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) =>
    minMaxOf(filterByTimeRange(lastData, fromSec, toSec).map((d) => d.value)),
  hasScaleData: (lastData) => lastData.length > 0,
};

type CipherPoint = { time: number; wt1: number; wt2: number };

export const CIPHER_B_INDICATOR_RECIPE: IndicatorPaneRecipe<
  CipherBRecipeRefs,
  CipherPoint
> = {
  pane: 'cipher-b',
  chartKey: 'cipherB',
  createSeries: (chart) => createCipherBSeries(chart),
  afterCreateSeries: (refs) =>
    attachIndicatorZoneBand(refs.wt1Series, WT_ZONE_LOW, WT_ZONE_HIGH),
  getMainSeries: (refs) => refs.wt1Series,
  setFullData: (refs, candles) => {
    setCipherBData(refs, candles);
    const { wt1, wt2 } = buildCipherBSeriesData(candles);
    return wt1.map((d, i) => ({
      time: d.time,
      wt1: d.value,
      wt2: wt2[i]?.value ?? 0,
    }));
  },
  afterFirstFullApply: (refs) => {
    refs.wt1Series.createPriceLine({ price: 0, ...midRefLine, lineWidth: 2 });
  },
  getFullMinMax: (lastData) =>
    minMaxClamped(
      lastData.flatMap((d) => [d.wt1, d.wt2]),
      WT_SCALE_MIN,
      WT_SCALE_MAX,
    ),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) => {
    const inRange = filterByTimeRange(lastData, fromSec, toSec);
    if (inRange.length === 0) return { min: WT_SCALE_MIN, max: WT_SCALE_MAX };
    return minMaxOf(inRange.flatMap((d) => [d.wt1, d.wt2]));
  },
  hasScaleData: (lastData) => lastData.length > 0,
};

export const EOM_INDICATOR_RECIPE: IndicatorPaneRecipe<
  EomRecipeRefs,
  ValuePoint
> = {
  pane: 'eom',
  chartKey: 'eom',
  createSeries: (chart) => createEomSeries(chart),
  getMainSeries: (refs) => refs.lineSeries,
  setFullData: (refs, candles) => {
    setEomData(refs, candles);
    return buildEomLineData(candles, 14).map((d) => ({
      time: d.time,
      value: d.value,
    }));
  },
  afterFirstFullApply: (refs) => {
    refs.lineSeries.createPriceLine({ price: 0, ...midRefLine, lineWidth: 2 });
  },
  getFullMinMax: (lastData) => minMaxOf(lastData.map((d) => d.value)),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) =>
    minMaxOf(filterByTimeRange(lastData, fromSec, toSec).map((d) => d.value)),
  hasScaleData: (lastData) => lastData.length > 0,
};

export const VWAP_INDICATOR_RECIPE: IndicatorPaneRecipe<
  VwapRecipeRefs,
  ValuePoint
> = {
  pane: 'vwap',
  chartKey: 'vwap',
  createSeries: (chart) => createVwapSeries(chart),
  getMainSeries: (refs) => refs.lineSeries,
  setFullData: (refs, candles) => {
    setVwapData(refs, candles);
    return buildVwapLineData(candles).map((d) => ({
      time: d.time,
      value: d.value,
    }));
  },
  getFullMinMax: (lastData) => minMaxOf(lastData.map((d) => d.value)),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) =>
    minMaxOf(filterByTimeRange(lastData, fromSec, toSec).map((d) => d.value)),
  hasScaleData: (lastData) => lastData.length > 0,
};

type NviPviPoint = { time: number; nvi: number; pvi: number };

export const NVI_PVI_INDICATOR_RECIPE: IndicatorPaneRecipe<
  NviPviRecipeRefs,
  NviPviPoint
> = {
  pane: 'nvi-pvi',
  chartKey: 'nviPvi',
  createSeries: (chart) => createNviPviSeries(chart),
  getMainSeries: (refs) => refs.nviSeries,
  setFullData: (refs, candles) => {
    setNviPviData(refs, candles);
    const { nvi, pvi } = buildNviPviSeriesData(candles);
    return nvi.map((d, i) => ({
      time: d.time,
      nvi: d.value,
      pvi: pvi[i]?.value ?? 0,
    }));
  },
  getFullMinMax: (lastData) =>
    minMaxOf(lastData.flatMap((d) => [d.nvi, d.pvi])),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) =>
    minMaxOf(
      filterByTimeRange(lastData, fromSec, toSec).flatMap((d) => [
        d.nvi,
        d.pvi,
      ]),
    ),
  hasScaleData: (lastData) => lastData.length > 0,
};

export const VOLUME_INDICATOR_RECIPE: IndicatorPaneRecipe<
  VolumeRecipeRefs,
  ValuePoint
> = {
  pane: 'volume',
  chartKey: 'volume',
  skipIdenticalFingerprint: true,
  createSeries: (chart) => createVolumeSeries(chart),
  getMainSeries: (refs) => refs.histogramSeries,
  getSeriesLength: (refs) => refs.histogramSeries.data()?.length ?? null,
  setFullData: (refs, candles) => {
    setVolumeData(refs, candles);
    return [];
  },
  tryIncremental: (refs, candles) => {
    updateVolumeLastBar(refs, candles);
    return [];
  },
  getFullMinMax: (_lastData, candles) => {
    if (candles.length === 0) return { min: 0, max: 0 };
    return getVolumeChartMinMaxInRange(candles, 0, candles.length - 1);
  },
  getMinMaxInRange: (_lastData, candles, fromSec, toSec) => {
    const indices = timeRangeToCandleIndices(candles, fromSec, toSec);
    if (!indices) return { min: 0, max: 0 };
    return getVolumeChartMinMaxInRange(candles, indices.iFrom, indices.iTo);
  },
  hasScaleData: (_lastData, candles) => candles.length > 0,
};

type CumulativePoint = {
  time: number;
  obv: number;
  ad: number;
  vpt: number;
};

export const CUMULATIVE_VOLUME_INDICATOR_RECIPE: IndicatorPaneRecipe<
  CumulativeVolumeRecipeRefs,
  CumulativePoint
> = {
  pane: 'cumulative-volume',
  chartKey: 'cumulativeVolume',
  minContainerSize: 100,
  createSeries: (chart) => createCumulativeVolumeSeries(chart),
  getMainSeries: (refs) => refs.obvSeries,
  setFullData: (refs, candles) => {
    setCumulativeVolumeData(refs, candles);
    const { fullData } = buildCumulativeVolumeSeriesData(candles);
    return fullData;
  },
  getFullMinMax: (lastData) =>
    minMaxOf(lastData.flatMap((d) => [d.obv, d.ad, d.vpt])),
  getMinMaxInRange: (lastData, _c, fromSec, toSec) =>
    minMaxOf(
      filterByTimeRange(lastData, fromSec, toSec).flatMap((d) => [
        d.obv,
        d.ad,
        d.vpt,
      ]),
    ),
  hasScaleData: (lastData) => lastData.length > 0,
};
