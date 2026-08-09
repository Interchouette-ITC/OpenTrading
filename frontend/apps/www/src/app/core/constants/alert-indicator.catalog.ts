// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { AlertOperator } from '../types/alert.types';
import {
  ADX_PERIOD,
  ATR_PERIOD,
  BOLLINGER_PERIOD,
  BREAKOUT_PERIOD_DEFAULT,
  CMF_PERIOD,
  EOM_PERIOD,
  MFI_PERIOD,
  RSI_PERIOD,
  STOCH_RSI_RSI_PERIOD,
} from './indicator.constants';

export type IndicatorAlertTier =
  | 'threshold'
  | 'signal'
  | 'derived'
  | 'deferred';

export interface IndicatorOutputDefinition {
  key: string;
  label: string;
}

export interface IndicatorCatalogEntry {
  id: string;
  label: string;
  tier: IndicatorAlertTier;
  outputs: IndicatorOutputDefinition[];
  defaultPeriod?: number;
  allowedOps: AlertOperator[];
  description: string;
}

const THRESHOLD_OPS: AlertOperator[] = [
  'gt',
  'gte',
  'lt',
  'lte',
  'crosses_above',
  'crosses_below',
  'eq',
];

const SIGNAL_OPS: AlertOperator[] = [
  'gt',
  'gte',
  'lt',
  'lte',
  'crosses_above',
  'crosses_below',
  'eq',
];

const EVENT_OPS: AlertOperator[] = ['eq'];

/**
 * Registry of indicators eligible for alert filters and condition alerts.
 * Math source: Rust/WASM via `indicator-snapshot.util.ts`.
 */
export const INDICATOR_ALERT_CATALOG: readonly IndicatorCatalogEntry[] = [
  {
    id: 'rsi',
    label: 'RSI',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'RSI' }],
    defaultPeriod: RSI_PERIOD,
    allowedOps: THRESHOLD_OPS,
    description: 'Relative Strength Index on close',
  },
  {
    id: 'mfi',
    label: 'MFI',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'MFI' }],
    defaultPeriod: MFI_PERIOD,
    allowedOps: THRESHOLD_OPS,
    description: 'Money Flow Index',
  },
  {
    id: 'stoch_rsi',
    label: 'Stoch RSI',
    tier: 'threshold',
    outputs: [
      { key: 'k', label: '%K' },
      { key: 'd', label: '%D' },
    ],
    defaultPeriod: STOCH_RSI_RSI_PERIOD,
    allowedOps: THRESHOLD_OPS,
    description: 'Stochastic RSI oscillator',
  },
  {
    id: 'macd',
    label: 'MACD',
    tier: 'threshold',
    outputs: [
      { key: 'macd', label: 'MACD line' },
      { key: 'signal', label: 'Signal' },
      { key: 'histogram', label: 'Histogram' },
    ],
    allowedOps: THRESHOLD_OPS,
    description: 'MACD (12, 26, 9 defaults)',
  },
  {
    id: 'atr',
    label: 'ATR',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'ATR' }],
    defaultPeriod: ATR_PERIOD,
    allowedOps: THRESHOLD_OPS,
    description: 'Average True Range',
  },
  {
    id: 'adx',
    label: 'ADX',
    tier: 'threshold',
    outputs: [
      { key: 'adx', label: 'ADX' },
      { key: 'plus_di', label: '+DI' },
      { key: 'minus_di', label: '−DI' },
    ],
    defaultPeriod: ADX_PERIOD,
    allowedOps: THRESHOLD_OPS,
    description: 'Average Directional Index',
  },
  {
    id: 'bollinger',
    label: 'Bollinger Bands',
    tier: 'threshold',
    outputs: [
      { key: 'upper', label: 'Upper' },
      { key: 'middle', label: 'Middle' },
      { key: 'lower', label: 'Lower' },
      { key: 'percent_b', label: '%B' },
    ],
    defaultPeriod: BOLLINGER_PERIOD,
    allowedOps: THRESHOLD_OPS,
    description: 'Bollinger Bands and %B',
  },
  {
    id: 'cmf',
    label: 'Chaikin MF',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'CMF' }],
    defaultPeriod: CMF_PERIOD,
    allowedOps: THRESHOLD_OPS,
    description: 'Chaikin Money Flow',
  },
  {
    id: 'eom',
    label: 'Ease of Movement',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'EOM' }],
    defaultPeriod: EOM_PERIOD,
    allowedOps: THRESHOLD_OPS,
    description: 'Ease of Movement',
  },
  {
    id: 'obv',
    label: 'OBV',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'OBV % change' }],
    allowedOps: THRESHOLD_OPS,
    description: 'On-Balance Volume (normalized % change from base)',
  },
  {
    id: 'ad',
    label: 'A/D Line',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'A/D % change' }],
    allowedOps: THRESHOLD_OPS,
    description: 'Accumulation/Distribution (normalized % change)',
  },
  {
    id: 'vpt',
    label: 'VPT',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'VPT % change' }],
    allowedOps: THRESHOLD_OPS,
    description: 'Volume Price Trend (normalized % change)',
  },
  {
    id: 'nvi',
    label: 'NVI',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'NVI' }],
    allowedOps: THRESHOLD_OPS,
    description: 'Negative Volume Index',
  },
  {
    id: 'pvi',
    label: 'PVI',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'PVI' }],
    allowedOps: THRESHOLD_OPS,
    description: 'Positive Volume Index',
  },
  {
    id: 'vwap',
    label: 'VWAP',
    tier: 'threshold',
    outputs: [{ key: 'value', label: 'VWAP' }],
    allowedOps: THRESHOLD_OPS,
    description: 'Volume Weighted Average Price (session reset by day)',
  },
  {
    id: 'breakout',
    label: 'Breakout',
    tier: 'signal',
    outputs: [{ key: 'signal', label: 'Signal (+1/−1/0)' }],
    defaultPeriod: BREAKOUT_PERIOD_DEFAULT,
    allowedOps: SIGNAL_OPS,
    description: 'Close breaks N-period high or low',
  },
  {
    id: 'cipher_b',
    label: 'Cipher B',
    tier: 'signal',
    outputs: [
      { key: 'wt1', label: 'WT1' },
      { key: 'wt2', label: 'WT2' },
      {
        key: 'divergence_bull',
        label: 'Bullish divergence (1=active)',
      },
      {
        key: 'divergence_bear',
        label: 'Bearish divergence (1=active)',
      },
    ],
    allowedOps: THRESHOLD_OPS,
    description: 'WaveTrend oscillator and pivot divergences',
  },
  {
    id: 'heikin_ashi',
    label: 'Heikin Ashi',
    tier: 'derived',
    outputs: [
      { key: 'direction', label: 'Direction (+1 up, −1 down)' },
      { key: 'close', label: 'HA close' },
    ],
    allowedOps: SIGNAL_OPS,
    description: 'Heikin Ashi candle direction at bar close',
  },
  {
    id: 'renko',
    label: 'Renko (ATR)',
    tier: 'derived',
    outputs: [
      { key: 'brick_up', label: 'Brick up (1=yes)' },
      { key: 'brick_close', label: 'Brick close' },
    ],
    defaultPeriod: ATR_PERIOD,
    allowedOps: EVENT_OPS,
    description: 'ATR Renko brick direction (evaluated on brick close)',
  },
] as const;

/** Indicator catalog entry. */
export function indicatorCatalogEntry(
  indicatorId: string,
): IndicatorCatalogEntry | undefined {
  return INDICATOR_ALERT_CATALOG.find((e) => e.id === indicatorId);
}

/** Indicator output label. */
export function indicatorOutputLabel(
  indicatorId: string,
  outputKey: string,
): string {
  const entry = indicatorCatalogEntry(indicatorId);
  const output = entry?.outputs.find((o) => o.key === outputKey);
  return output?.label ?? outputKey;
}

/** Active indicator catalog. */
export function activeIndicatorCatalog(): IndicatorCatalogEntry[] {
  return INDICATOR_ALERT_CATALOG.filter((e) => e.tier !== 'deferred');
}
