// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  calculate_cipher_b,
  calculate_mfi,
  calculate_renko_atr,
  calculate_rsi,
  WasmOhlcv,
} from 'open-trading-wasm';
import type { OhlcCandle } from '../load/chart.service';
import {
  ATR_PERIOD,
  BREAKOUT_PERIOD_DEFAULT,
  BREAKOUT_SMOOTH_BARS,
  CMF_PERIOD,
  EOM_PERIOD,
  MFI_PERIOD,
  RSI_PERIOD,
} from '../../constants/indicator.constants';
import { indicatorCatalogEntry } from '../../constants/alert-indicator.catalog';
import {
  buildAdxSeriesData,
  buildAtrLineData,
  buildBollingerBands,
  buildBreakoutLineData,
  buildCmfLineData,
  buildCumulativeVolumeSeriesData,
  buildEomLineData,
  buildHeikinAshiCandles,
  buildMacdSeriesData,
  buildNviPviSeriesData,
  buildStochRsiSeriesData,
  buildVwapLineData,
} from './indicator-data.util';

/** Values for one indicator at a bar index, keyed by output id. */
export type IndicatorOutputValues = Record<string, number>;

/** Full snapshot: indicator id → output values at the evaluation bar. */
export type IndicatorSnapshot = Record<string, IndicatorOutputValues>;

function lastLineValue(
  series: { value: number }[],
  index: number,
): number | null {
  const point = series[index];
  if (!point || !Number.isFinite(point.value)) return null;
  return point.value;
}

function sortedCandles(candles: OhlcCandle[]): OhlcCandle[] {
  return [...candles].sort((a, b) => a.open_time - b.open_time);
}

function computeRsiAt(
  candles: OhlcCandle[],
  index: number,
  period: number = RSI_PERIOD,
): IndicatorOutputValues {
  const closes = new Float64Array(candles.map((c) => c.close));
  const rsiValues = calculate_rsi(closes, period);
  const value = rsiValues[index];
  return Number.isFinite(value) ? { value } : {};
}

function computeMfiAt(
  candles: OhlcCandle[],
  index: number,
  period: number = MFI_PERIOD,
): IndicatorOutputValues {
  const ohlcv = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const mfiValues = calculate_mfi(ohlcv, period);
  const value = mfiValues[index];
  return Number.isFinite(value) ? { value } : {};
}

function computeStochRsiAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const { k, d } = buildStochRsiSeriesData(candles);
  const kVal = lastLineValue(k, index);
  const dVal = lastLineValue(d, index);
  const out: IndicatorOutputValues = {};
  if (kVal !== null) out['k'] = kVal;
  if (dVal !== null) out['d'] = dVal;
  return out;
}

function computeMacdAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const { macd, signal, histogram } = buildMacdSeriesData(candles, 12, 26, 9);
  const out: IndicatorOutputValues = {};
  const macdVal = lastLineValue(macd, index);
  const signalVal = lastLineValue(signal, index);
  const histVal = lastLineValue(histogram, index);
  if (macdVal !== null) out['macd'] = macdVal;
  if (signalVal !== null) out['signal'] = signalVal;
  if (histVal !== null) out['histogram'] = histVal;
  return out;
}

function computeAtrAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const series = buildAtrLineData(candles);
  const value = lastLineValue(series, index);
  return value !== null ? { value } : {};
}

function computeAdxAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const { adx, plusDi, minusDi } = buildAdxSeriesData(candles);
  const out: IndicatorOutputValues = {};
  const adxVal = lastLineValue(adx, index);
  const plusVal = lastLineValue(plusDi, index);
  const minusVal = lastLineValue(minusDi, index);
  if (adxVal !== null) out['adx'] = adxVal;
  if (plusVal !== null) out['plus_di'] = plusVal;
  if (minusVal !== null) out['minus_di'] = minusVal;
  return out;
}

function computeBollingerAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const { upper, middle, lower } = buildBollingerBands(candles);
  const out: IndicatorOutputValues = {};
  const upperVal = lastLineValue(upper, index);
  const middleVal = lastLineValue(middle, index);
  const lowerVal = lastLineValue(lower, index);
  if (upperVal !== null) out['upper'] = upperVal;
  if (middleVal !== null) out['middle'] = middleVal;
  if (lowerVal !== null) out['lower'] = lowerVal;
  const close = candles[index]?.close;
  if (
    upperVal !== null &&
    lowerVal !== null &&
    upperVal !== lowerVal &&
    Number.isFinite(close)
  ) {
    out['percent_b'] = (close - lowerVal) / (upperVal - lowerVal);
  }
  return out;
}

function computeCmfAt(
  candles: OhlcCandle[],
  index: number,
  period: number,
): IndicatorOutputValues {
  const series = buildCmfLineData(candles, period);
  const value = lastLineValue(series, index);
  return value !== null ? { value } : {};
}

function computeEomAt(
  candles: OhlcCandle[],
  index: number,
  period: number,
): IndicatorOutputValues {
  const series = buildEomLineData(candles, period);
  const value = lastLineValue(series, index);
  return value !== null ? { value } : {};
}

function computeVolumeAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const { obv, ad, vpt } = buildCumulativeVolumeSeriesData(candles);
  return {
    obv: lastLineValue(obv, index) ?? Number.NaN,
    ad: lastLineValue(ad, index) ?? Number.NaN,
    vpt: lastLineValue(vpt, index) ?? Number.NaN,
  };
}

function computeNviAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const { nvi } = buildNviPviSeriesData(candles);
  const value = lastLineValue(nvi, index);
  return value !== null ? { value } : {};
}

function computePviAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const { pvi } = buildNviPviSeriesData(candles);
  const value = lastLineValue(pvi, index);
  return value !== null ? { value } : {};
}

function computeVwapAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const series = buildVwapLineData(candles);
  const value = lastLineValue(series, index);
  return value !== null ? { value } : {};
}

function computeBreakoutAt(
  candles: OhlcCandle[],
  index: number,
  period: number,
): IndicatorOutputValues {
  const series = buildBreakoutLineData(candles, period, BREAKOUT_SMOOTH_BARS);
  const value = lastLineValue(series, index);
  return value !== null ? { signal: value } : {};
}

function computeCipherBAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const ohlcv = candles.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const result = calculate_cipher_b(ohlcv);
  const wt1 = result.wt1[index];
  const wt2 = result.wt2[index];
  const out: IndicatorOutputValues = {};
  if (Number.isFinite(wt1)) out['wt1'] = wt1 as number;
  if (Number.isFinite(wt2)) out['wt2'] = wt2 as number;

  const divIndices = result.div_indices;
  const divKinds = result.div_kinds;
  out['divergence_bull'] = 0;
  out['divergence_bear'] = 0;
  for (let i = 0; i < divIndices.length; i++) {
    if (divIndices[i] === index) {
      if (divKinds[i] === 0) out['divergence_bull'] = 1;
      if (divKinds[i] === 1) out['divergence_bear'] = 1;
    }
  }
  return out;
}

function computeHeikinAshiAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const { raw } = buildHeikinAshiCandles(candles);
  const ha = raw[index];
  if (!ha) return {};
  const direction = ha.close >= ha.open ? 1 : -1;
  return { direction, close: ha.close };
}

function computeRenkoAt(
  candles: OhlcCandle[],
  index: number,
): IndicatorOutputValues {
  const sorted = sortedCandles(candles);
  const ohlcv = sorted.map(
    (c) => new WasmOhlcv(c.open, c.high, c.low, c.close, c.volume),
  );
  const bricks = calculate_renko_atr(ohlcv, ATR_PERIOD);
  const brick = bricks.find((b) => b.source_index === index);
  if (!brick) return {};
  return {
    brick_up: brick.up ? 1 : 0,
    brick_close: brick.close,
  };
}

const INDICATOR_COMPUTERS: Record<
  string,
  (
    candles: OhlcCandle[],
    index: number,
    period?: number,
  ) => IndicatorOutputValues
> = {
  rsi: (c, i, p) => computeRsiAt(c, i, p ?? RSI_PERIOD),
  mfi: (c, i, p) => computeMfiAt(c, i, p ?? MFI_PERIOD),
  stoch_rsi: (c, i) => computeStochRsiAt(c, i),
  macd: (c, i) => computeMacdAt(c, i),
  atr: (c, i) => computeAtrAt(c, i),
  adx: (c, i) => computeAdxAt(c, i),
  bollinger: (c, i) => computeBollingerAt(c, i),
  cmf: (c, i, p) => computeCmfAt(c, i, p ?? CMF_PERIOD),
  eom: (c, i, p) => computeEomAt(c, i, p ?? EOM_PERIOD),
  obv: (c, i) => ({ value: computeVolumeAt(c, i)['obv'] }),
  ad: (c, i) => ({ value: computeVolumeAt(c, i)['ad'] }),
  vpt: (c, i) => ({ value: computeVolumeAt(c, i)['vpt'] }),
  nvi: (c, i) => computeNviAt(c, i),
  pvi: (c, i) => computePviAt(c, i),
  vwap: (c, i) => computeVwapAt(c, i),
  breakout: (c, i, p) => computeBreakoutAt(c, i, p ?? BREAKOUT_PERIOD_DEFAULT),
  cipher_b: (c, i) => computeCipherBAt(c, i),
  heikin_ashi: (c, i) => computeHeikinAshiAt(c, i),
  renko: (c, i) => computeRenkoAt(c, i),
};

export interface SnapshotOptions {
  /** Bar index to evaluate; default last bar. */
  barIndex?: number;
  /** Subset of indicator ids; default all active catalog entries. */
  indicatorIds?: string[];
  /** Per-indicator period overrides (e.g. from alert filter rows). */
  periodOverrides?: Record<string, number>;
}

/**
 * Computes indicator output values at one bar index.
 * Uses the same WASM paths as chart rendering.
 */
export function buildIndicatorSnapshot(
  candles: OhlcCandle[],
  options: SnapshotOptions = {},
): IndicatorSnapshot {
  if (candles.length === 0) return {};

  const sorted = sortedCandles(candles);
  const index =
    options.barIndex !== undefined
      ? Math.min(Math.max(0, options.barIndex), sorted.length - 1)
      : sorted.length - 1;

  const ids =
    options.indicatorIds ??
    Object.keys(INDICATOR_COMPUTERS).filter(
      (id) => indicatorCatalogEntry(id)?.tier !== 'deferred',
    );

  const snapshot: IndicatorSnapshot = {};
  for (const id of ids) {
    const compute = INDICATOR_COMPUTERS[id];
    if (!compute) continue;
    const period =
      options.periodOverrides?.[id] ?? indicatorCatalogEntry(id)?.defaultPeriod;
    const values = compute(sorted, index, period);
    if (Object.keys(values).length > 0) {
      snapshot[id] = values;
    }
  }
  return snapshot;
}

/** Reads one output from a snapshot; returns null when missing or non-finite. */
export function snapshotValue(
  snapshot: IndicatorSnapshot,
  indicatorId: string,
  output: string,
): number | null {
  const value = snapshot[indicatorId]?.[output];
  if (value === undefined || !Number.isFinite(value)) return null;
  return value;
}

/** Builds snapshot values for a list of indicator filters (deduped by indicator id). */
export function snapshotForFilters(
  candles: OhlcCandle[],
  filters: { indicatorId: string; period?: number }[],
  barIndex?: number,
): IndicatorSnapshot {
  const ids = [...new Set(filters.map((f) => f.indicatorId))];
  const periodOverrides: Record<string, number> = {};
  for (const filter of filters) {
    if (filter.period !== undefined) {
      periodOverrides[filter.indicatorId] = filter.period;
    }
  }
  return buildIndicatorSnapshot(candles, {
    barIndex,
    indicatorIds: ids,
    periodOverrides,
  });
}
