// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type {
  CandlestickData,
  LineData,
  HistogramData,
  UTCTimestamp,
  WhitespaceData,
} from 'lightweight-charts';
import {
  calculate_rsi,
  calculate_mfi,
  calculate_stoch_rsi,
  calculate_bollinger,
  calculate_atr,
  calculate_adx,
  calculate_cmf,
  calculate_macd,
  calculate_cipher_b,
  calculate_breakout,
  calculate_nvi_pvi,
  calculate_obv,
  calculate_accumulation_distribution,
  calculate_vpt,
  calculate_vwap,
  calculate_eom,
  calculate_heikin_ashi,
  WasmOhlcv,
  type WasmHeikinAshi,
} from 'open-trading-wasm';
import type { OhlcCandle } from '../load/chart.service';
import { PriceCandleMode } from '../../types/center-chart.types';
import { TP_DOWN, TP_UP } from '../../constants/colors';
import { openTimeMsToUtcTimestamp } from '../sync/chart-time.util';
import {
  ATR_PERIOD,
  ADX_PERIOD,
  BOLLINGER_MULT,
  BOLLINGER_PERIOD,
  INDICATOR_MID_LEVEL,
  MFI_PERIOD,
  RSI_PERIOD,
  STOCH_RSI_RSI_PERIOD,
  STOCH_RSI_SMOOTH_D,
  STOCH_RSI_SMOOTH_K,
  STOCH_RSI_STOCH_PERIOD,
} from '../../constants/indicator.constants';

function lineSeriesTimes(candles: OhlcCandle[]): UTCTimestamp[] {
  return candles.map(
    (c) => openTimeMsToUtcTimestamp(c.open_time) as UTCTimestamp,
  );
}

function histogramTimes(candles: OhlcCandle[]): UTCTimestamp[] {
  return lineSeriesTimes(candles);
}

/** Builds price candlestick data. */
export function buildPriceCandlestickData(
  candles: OhlcCandle[],
  mode: PriceCandleMode,
): (CandlestickData<UTCTimestamp> | WhitespaceData<UTCTimestamp>)[] {
  if (mode === PriceCandleMode.HeikinAshi) {
    return buildHeikinAshiCandlestickData(candles);
  }
  return buildOhlcCandlestickData(candles);
}

/** Builds heikin ashi candles. */
export function buildHeikinAshiCandles(candles: OhlcCandle[]): {
  data: LineData<UTCTimestamp>[];
  raw: WasmHeikinAshi[];
} {
  const ohlcv: WasmOhlcv[] = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const ha: WasmHeikinAshi[] = calculate_heikin_ashi(ohlcv);
  const data: LineData<UTCTimestamp>[] = ha.map((h, i) => ({
    time: openTimeMsToUtcTimestamp(candles[i].open_time) as UTCTimestamp,
    value: h.close,
  }));
  return { data, raw: ha };
}

/** Builds heikin ashi candlestick data. */
export function buildHeikinAshiCandlestickData(
  candles: OhlcCandle[],
): CandlestickData<UTCTimestamp>[] {
  const { raw } = buildHeikinAshiCandles(candles);
  return raw.map((h, i) => ({
    time: openTimeMsToUtcTimestamp(candles[i].open_time) as UTCTimestamp,
    open: h.open,
    high: h.high,
    low: h.low,
    close: h.close,
  }));
}

/** Builds ohlc candlestick data. */
export function buildOhlcCandlestickData(
  candles: OhlcCandle[],
): CandlestickData<UTCTimestamp>[] {
  return candles.map((c) => ({
    time: openTimeMsToUtcTimestamp(c.open_time) as UTCTimestamp,
    open: c.open,
    high: c.high,
    low: c.low,
    close: c.close,
  }));
}

/** Computes sma for closes. */
export function computeSmaForCloses(
  closes: number[],
  candles: OhlcCandle[],
  period: number,
): LineData<UTCTimestamp>[] {
  const out: LineData<UTCTimestamp>[] = [];
  for (let i = period - 1; i < closes.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += closes[j];
    out.push({
      time: openTimeMsToUtcTimestamp(candles[i].open_time) as UTCTimestamp,
      value: sum / period,
    });
  }
  return out;
}

/** Computes ema for closes. */
export function computeEmaForCloses(
  closes: number[],
  candles: OhlcCandle[],
  period: number,
): LineData<UTCTimestamp>[] {
  const k = 2 / (period + 1);
  const out: LineData<UTCTimestamp>[] = [];
  let ema = closes[0];
  out.push({
    time: openTimeMsToUtcTimestamp(candles[0].open_time) as UTCTimestamp,
    value: ema,
  });
  for (let i = 1; i < closes.length; i++) {
    ema = k * closes[i] + (1 - k) * ema;
    out.push({
      time: openTimeMsToUtcTimestamp(candles[i].open_time) as UTCTimestamp,
      value: ema,
    });
  }
  return out;
}

/** Builds rsi line data. */
export function buildRsiLineData(
  candles: OhlcCandle[],
): LineData<UTCTimestamp>[] {
  if (candles.length === 0) return [];
  const closes = new Float64Array(candles.map((c) => c.close));
  const rsiValues = calculate_rsi(closes, RSI_PERIOD);
  const times = lineSeriesTimes(candles);
  return times.map((time, i) => ({
    time,
    value: Number.isFinite(rsiValues[i]) ? rsiValues[i] : INDICATOR_MID_LEVEL,
  }));
}

/** Builds mfi line data. */
export function buildMfiLineData(
  candles: OhlcCandle[],
): LineData<UTCTimestamp>[] {
  if (candles.length === 0) return [];
  const ohlcv: WasmOhlcv[] = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const mfiValues = calculate_mfi(ohlcv, MFI_PERIOD);
  const times = lineSeriesTimes(candles);
  return times.map((time, i) => ({
    time,
    value: Number.isFinite(mfiValues[i]) ? mfiValues[i] : INDICATOR_MID_LEVEL,
  }));
}

/** Builds stoch rsi series data. */
export function buildStochRsiSeriesData(candles: OhlcCandle[]): {
  k: LineData<UTCTimestamp>[];
  d: LineData<UTCTimestamp>[];
} {
  if (candles.length === 0) return { k: [], d: [] };
  const closes = new Float64Array(candles.map((c) => c.close));
  const result = calculate_stoch_rsi(
    closes,
    STOCH_RSI_RSI_PERIOD,
    STOCH_RSI_STOCH_PERIOD,
    STOCH_RSI_SMOOTH_K,
    STOCH_RSI_SMOOTH_D,
  );
  const kValues = Array.from(result.k);
  const dValues = Array.from(result.d);
  const times = lineSeriesTimes(candles);
  const k: LineData<UTCTimestamp>[] = times.map((time, i) => ({
    time,
    value: Number.isFinite(kValues[i]) ? kValues[i] : INDICATOR_MID_LEVEL,
  }));
  const d: LineData<UTCTimestamp>[] = times.map((time, i) => ({
    time,
    value: Number.isFinite(dValues[i]) ? dValues[i] : INDICATOR_MID_LEVEL,
  }));
  return { k, d };
}

/** Builds bollinger bands. */
export function buildBollingerBands(candles: OhlcCandle[]): {
  upper: LineData<UTCTimestamp>[];
  middle: LineData<UTCTimestamp>[];
  lower: LineData<UTCTimestamp>[];
} {
  if (candles.length === 0) return { upper: [], middle: [], lower: [] };
  const closes = new Float64Array(candles.map((c) => c.close));
  const result = calculate_bollinger(closes, BOLLINGER_PERIOD, BOLLINGER_MULT);
  const times = lineSeriesTimes(candles);
  const toLineData = (arr: Float64Array): LineData<UTCTimestamp>[] =>
    times.map((time, i) => ({
      time,
      value: Number.isFinite(arr[i]) ? arr[i] : 0,
    }));
  return {
    upper: toLineData(result.upper),
    middle: toLineData(result.middle),
    lower: toLineData(result.lower),
  };
}

/** Builds atr line data. */
export function buildAtrLineData(
  candles: OhlcCandle[],
): LineData<UTCTimestamp>[] {
  if (candles.length === 0) return [];
  const high = new Float64Array(candles.map((c) => c.high));
  const low = new Float64Array(candles.map((c) => c.low));
  const close = new Float64Array(candles.map((c) => c.close));
  const atrValues = calculate_atr(high, low, close, ATR_PERIOD);
  const times = lineSeriesTimes(candles);
  return times.map((time, i) => ({
    time,
    value: Number.isFinite(atrValues[i]) ? atrValues[i] : 0,
  }));
}

/** Builds adx series data. */
export function buildAdxSeriesData(candles: OhlcCandle[]): {
  adx: LineData<UTCTimestamp>[];
  plusDi: LineData<UTCTimestamp>[];
  minusDi: LineData<UTCTimestamp>[];
} {
  if (candles.length === 0) return { adx: [], plusDi: [], minusDi: [] };
  const high = new Float64Array(candles.map((c) => c.high));
  const low = new Float64Array(candles.map((c) => c.low));
  const close = new Float64Array(candles.map((c) => c.close));
  const result = calculate_adx(high, low, close, ADX_PERIOD);
  const times = lineSeriesTimes(candles);
  const toLineData = (arr: Float64Array): LineData<UTCTimestamp>[] =>
    times.map((time, i) => ({
      time,
      value: Number.isFinite(arr[i]) ? arr[i] : 0,
    }));
  return {
    adx: toLineData(result.adx),
    plusDi: toLineData(result.plus_di),
    minusDi: toLineData(result.minus_di),
  };
}

/** Builds cmf line data. */
export function buildCmfLineData(
  candles: OhlcCandle[],
  period: number,
): LineData<UTCTimestamp>[] {
  if (candles.length === 0) return [];
  const ohlcv: WasmOhlcv[] = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const cmfValues = calculate_cmf(ohlcv, period);
  const times = lineSeriesTimes(candles);
  return times.map((time, i) => ({
    time,
    value: Number.isFinite(cmfValues[i]) ? cmfValues[i] : 0,
  }));
}

/** Builds macd series data. */
export function buildMacdSeriesData(
  candles: OhlcCandle[],
  fast: number,
  slow: number,
  signal: number,
): {
  histogram: HistogramData<UTCTimestamp>[];
  macd: LineData<UTCTimestamp>[];
  signal: LineData<UTCTimestamp>[];
} {
  if (candles.length === 0) return { histogram: [], macd: [], signal: [] };
  const closes = new Float64Array(candles.map((c) => c.close));
  const macdPoints = calculate_macd(closes, fast, slow, signal);
  const barTimes = histogramTimes(candles);
  const lineTimes = lineSeriesTimes(candles);
  const histogram: HistogramData<UTCTimestamp>[] = barTimes.map((time, i) => ({
    time,
    value: Number.isFinite(macdPoints[i].histogram)
      ? macdPoints[i].histogram
      : 0,
  }));
  const macd: LineData<UTCTimestamp>[] = lineTimes.map((time, i) => ({
    time,
    value: Number.isFinite(macdPoints[i].macd) ? macdPoints[i].macd : 0,
  }));
  const signalData: LineData<UTCTimestamp>[] = lineTimes.map((time, i) => ({
    time,
    value: Number.isFinite(macdPoints[i].signal) ? macdPoints[i].signal : 0,
  }));
  return { histogram, macd, signal: signalData };
}

/** Builds cipher bseries data. */
export function buildCipherBSeriesData(candles: OhlcCandle[]): {
  wt1: LineData<UTCTimestamp>[];
  wt2: LineData<UTCTimestamp>[];
} {
  if (candles.length === 0) return { wt1: [], wt2: [] };
  const ohlcv: WasmOhlcv[] = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const result = calculate_cipher_b(ohlcv);
  const wt1Values = Array.from(result.wt1);
  const wt2Values = Array.from(result.wt2);
  const times = lineSeriesTimes(candles);
  let lastFinite = 0;
  const wt1: LineData<UTCTimestamp>[] = times.map((time, i) => {
    const v = wt1Values[i];
    if (Number.isFinite(v)) lastFinite = v as number;
    return { time, value: Number.isFinite(v) ? (v as number) : lastFinite };
  });
  const wt2: LineData<UTCTimestamp>[] = wt2Values
    .map((value, i) => ({ time: times[i], value }))
    .filter((d) => Number.isFinite(d.value));
  return { wt1, wt2 };
}

/** Builds breakout line data. */
export function buildBreakoutLineData(
  candles: OhlcCandle[],
  period: number,
  smoothBars: number,
): LineData<UTCTimestamp>[] {
  if (candles.length === 0) return [];
  const high = new Float64Array(candles.map((c) => c.high));
  const low = new Float64Array(candles.map((c) => c.low));
  const close = new Float64Array(candles.map((c) => c.close));
  const values = calculate_breakout(high, low, close, period, smoothBars);
  const times = lineSeriesTimes(candles);
  return times.map((time, i) => ({
    time,
    value: Number.isFinite(values[i]) ? values[i] : 0,
  }));
}

/** Builds nvi pvi series data. */
export function buildNviPviSeriesData(candles: OhlcCandle[]): {
  nvi: LineData<UTCTimestamp>[];
  pvi: LineData<UTCTimestamp>[];
} {
  if (candles.length === 0) return { nvi: [], pvi: [] };
  const ohlcv: WasmOhlcv[] = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const result = calculate_nvi_pvi(ohlcv);
  const nviValues = result.nvi;
  const pviValues = result.pvi;
  const times = lineSeriesTimes(candles);
  const nvi: LineData<UTCTimestamp>[] = times.map((time, i) => ({
    time,
    value: Number.isFinite(nviValues[i]) ? nviValues[i] : 0,
  }));
  const pvi: LineData<UTCTimestamp>[] = times.map((time, i) => ({
    time,
    value: Number.isFinite(pviValues[i]) ? pviValues[i] : 0,
  }));
  return { nvi, pvi };
}

/** Builds cumulative volume series data. */
export function buildCumulativeVolumeSeriesData(candles: OhlcCandle[]): {
  obv: LineData<UTCTimestamp>[];
  ad: LineData<UTCTimestamp>[];
  vpt: LineData<UTCTimestamp>[];
  fullData: { time: UTCTimestamp; obv: number; ad: number; vpt: number }[];
} {
  if (candles.length === 0) return { obv: [], ad: [], vpt: [], fullData: [] };
  const sorted = [...candles].sort((a, b) => a.open_time - b.open_time);
  const toOhlcv = (c: OhlcCandle) =>
    new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume);
  const obvRaw: number[] = Array.from(calculate_obv(sorted.map(toOhlcv)));
  const adRaw: number[] = Array.from(
    calculate_accumulation_distribution(sorted.map(toOhlcv)),
  );
  const vptRaw: number[] = Array.from(calculate_vpt(sorted.map(toOhlcv)));
  const n = Math.min(sorted.length, obvRaw.length, adRaw.length, vptRaw.length);
  if (n === 0) return { obv: [], ad: [], vpt: [], fullData: [] };
  const normalizePercentChange = (series: number[]): number[] => {
    if (series.length === 0) return [];
    let base = series[0];
    if (
      typeof base !== 'number' ||
      !Number.isFinite(base) ||
      Math.abs(base) < 1e-30
    ) {
      const firstValid = series.find(
        (v) => Number.isFinite(v) && Math.abs(v) >= 1e-30,
      );
      if (firstValid === undefined) return series.map(() => 0);
      base = firstValid;
    }
    const scale = Math.abs(base) >= 1e-30 ? 100 / base : 0;
    return series.map((v) => (Number.isFinite(v) ? (v - base) * scale : 0));
  };
  const obv = normalizePercentChange(obvRaw.slice(0, n));
  const ad = normalizePercentChange(adRaw.slice(0, n));
  const vpt = normalizePercentChange(vptRaw.slice(0, n));
  const times = sorted
    .slice(0, n)
    .map((c) => openTimeMsToUtcTimestamp(c.open_time) as UTCTimestamp);
  const fullData: {
    time: UTCTimestamp;
    obv: number;
    ad: number;
    vpt: number;
  }[] = times.map((time, i) => ({
    time,
    obv: obv[i],
    ad: ad[i],
    vpt: vpt[i],
  }));
  const toData = (values: number[]): LineData<UTCTimestamp>[] =>
    times
      .map((time, i) => ({ time, value: values[i] }))
      .filter((d) => Number.isFinite(d.value));
  return {
    obv: toData(obv),
    ad: toData(ad),
    vpt: toData(vpt),
    fullData,
  };
}

/** Builds vwap line data. */
export function buildVwapLineData(
  candles: OhlcCandle[],
): LineData<UTCTimestamp>[] {
  if (candles.length === 0) return [];
  const ohlcv: WasmOhlcv[] = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const timesSec = new Float64Array(
    candles.map((c) => openTimeMsToUtcTimestamp(c.open_time)),
  );
  const vwapValues = calculate_vwap(ohlcv, timesSec);
  const times = lineSeriesTimes(candles);
  return times
    .map((time, i) => ({ time, value: vwapValues[i] }))
    .filter((d) => Number.isFinite(d.value));
}

/** Builds eom line data. */
export function buildEomLineData(
  candles: OhlcCandle[],
  period: number,
): LineData<UTCTimestamp>[] {
  if (candles.length === 0) return [];
  const ohlcv: WasmOhlcv[] = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const eomValues = calculate_eom(ohlcv, period);
  const times = lineSeriesTimes(candles);
  return times.map((time, i) => ({
    time,
    value: Number.isFinite(eomValues[i]) ? eomValues[i] : 0,
  }));
}

/** Builds volume histogram data. */
export function buildVolumeHistogramData(
  candles: OhlcCandle[],
): HistogramData<UTCTimestamp>[] {
  return candles.map((c) => ({
    time: openTimeMsToUtcTimestamp(c.open_time) as UTCTimestamp,
    value: c.volume,
    color: c.close >= c.open ? `${TP_UP}80` : `${TP_DOWN}80`,
  }));
}

/** Builds volume sma line data. */
export function buildVolumeSmaLineData(
  candles: OhlcCandle[],
  period: number,
): LineData<UTCTimestamp>[] {
  if (candles.length === 0 || period <= 0) return [];
  const out: LineData<UTCTimestamp>[] = [];
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      sum += candles[j].volume;
    }
    out.push({
      time: openTimeMsToUtcTimestamp(candles[i].open_time) as UTCTimestamp,
      value: sum / period,
    });
  }
  return out;
}
