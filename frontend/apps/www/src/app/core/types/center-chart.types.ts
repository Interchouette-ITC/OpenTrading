// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { InputSignal } from '@angular/core';
import type { OhlcCandle } from '../chart/load/chart.service';

/** Chart/indicator type assignable to a center section. */
export type CenterChartType =
  | 'none'
  | 'price'
  | 'volume'
  | 'priceMa'
  | 'macd'
  | 'rsi'
  | 'mfi'
  | 'stochRsi'
  | 'cipherB'
  | 'bollinger'
  | 'atr'
  | 'adx'
  | 'breakout'
  | 'cmf'
  | 'cumulativeVolume'
  | 'vwap'
  | 'eom'
  | 'nviPvi'
  | 'patternReco';

/** Any chart type that actually renders a chart (i.e. excluding 'none'). */
export type ExportableChartType = Exclude<CenterChartType, 'none'>;

/** Price section candle rendering mode. */
export enum PriceCandleMode {
  Candles = 'candles',
  HeikinAshi = 'heikinAshi',
  Renko = 'renko',
}

/** Default mode for Price sections and chart inputs when none is stored. */
export const DEFAULT_PRICE_CANDLE_MODE = PriceCandleMode.HeikinAshi;

/** Modes forced for non-Price price-chart sections. */
export const PRICE_MA_CANDLE_MODE = PriceCandleMode.HeikinAshi;
export const PATTERN_RECO_CANDLE_MODE = PriceCandleMode.Candles;

export const PRICE_CANDLE_MODES: readonly PriceCandleMode[] = [
  PriceCandleMode.Candles,
  PriceCandleMode.HeikinAshi,
  PriceCandleMode.Renko,
] as const;

export const PRICE_CANDLE_MODE_LABELS: Record<PriceCandleMode, string> = {
  [PriceCandleMode.Candles]: 'Candles',
  [PriceCandleMode.HeikinAshi]: 'Heikin Ashi',
  [PriceCandleMode.Renko]: 'Renko',
};

/** Returns true when value is a known price candle mode. */
export function isPriceCandleMode(value: unknown): value is PriceCandleMode {
  return (
    value === PriceCandleMode.Candles ||
    value === PriceCandleMode.HeikinAshi ||
    value === PriceCandleMode.Renko
  );
}

/** Single section in the center strip: id, height share (flex ratio), and chart type. */
export interface CenterSectionLayout {
  id: string;
  heightRatio: number;
  chartType: CenterChartType;
}

/** All chart type options for dropdowns. */
export const CENTER_CHART_TYPES: readonly CenterChartType[] = [
  'none',
  'price',
  'volume',
  'priceMa',
  'macd',
  'rsi',
  'mfi',
  'stochRsi',
  'cipherB',
  'bollinger',
  'atr',
  'adx',
  'breakout',
  'cmf',
  'cumulativeVolume',
  'vwap',
  'eom',
  'nviPvi',
  'patternReco',
] as const;

/** Chart types offered for manual from-data screenshot export (excludes pattern reco; in-view only). */
export const SCREENSHOT_FROM_DATA_CHART_TYPES: readonly ExportableChartType[] =
  CENTER_CHART_TYPES.filter(
    (t): t is ExportableChartType => t !== 'none' && t !== 'patternReco',
  );

/** Human-readable label for each chart type. */
export const CENTER_CHART_TYPE_LABELS: Record<CenterChartType, string> = {
  none: 'None',
  price: 'Price',
  volume: 'Vols',
  priceMa: 'Price (SMA/EMA)',
  macd: 'MACD',
  rsi: 'RSI',
  mfi: 'MFI',
  stochRsi: 'Stoch RSI',
  cipherB: 'Cipher B',
  bollinger: 'Bollinger',
  atr: 'ATR',
  adx: 'ADX',
  breakout: 'Breakout',
  cmf: 'Chaikin Money Flow',
  cumulativeVolume: 'Cumulative volume',
  vwap: 'VWAP',
  eom: 'Ease of Movement',
  nviPvi: 'NVI/PVI',
  patternReco: 'Plan + Pattern reco',
};

/** Shared input signal contract for center-section indicator chart components. */
export interface CenterSectionChartInputSignals {
  readonly symbol: InputSignal<string>;
  readonly exchangeId: InputSignal<number>;
  readonly candles: InputSignal<OhlcCandle[]>;
  readonly loading: InputSignal<boolean>;
  readonly error: InputSignal<boolean>;
  readonly sectionId: InputSignal<string | null>;
  readonly autoFitOnInit: InputSignal<boolean>;
  readonly showTimeAxis: InputSignal<boolean>;
}
