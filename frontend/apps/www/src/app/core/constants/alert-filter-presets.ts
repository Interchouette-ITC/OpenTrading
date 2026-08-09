// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IndicatorFilter } from '../types/alert.types';

export interface IndicatorFilterPreset {
  id: string;
  label: string;
  /** Short trader hint shown under the chip. */
  hint: string;
  /** Suggested candle direction to pair with (UI hint only). */
  pairsWith?: 'up' | 'down' | 'any';
  filters: IndicatorFilter[];
}

/** Quick-start filter recipes for candle-sound alerts (all AND). */
export const INDICATOR_FILTER_PRESETS: readonly IndicatorFilterPreset[] = [
  {
    id: 'oversold_bounce',
    label: 'Oversold bounce',
    hint: 'RSI < 30 — pair with ▲ green sound',
    pairsWith: 'up',
    filters: [
      { indicatorId: 'rsi', output: 'value', op: 'lt', value: 30, period: 14 },
    ],
  },
  {
    id: 'overbought_fade',
    label: 'Overbought fade',
    hint: 'RSI > 70 — pair with ▼ red sound',
    pairsWith: 'down',
    filters: [
      { indicatorId: 'rsi', output: 'value', op: 'gt', value: 70, period: 14 },
    ],
  },
  {
    id: 'overbought_mfi',
    label: 'Overbought money flow',
    hint: 'MFI > 80 — exhaustion zone',
    pairsWith: 'down',
    filters: [
      { indicatorId: 'mfi', output: 'value', op: 'gt', value: 80, period: 14 },
    ],
  },
  {
    id: 'oversold_mfi',
    label: 'Oversold money flow',
    hint: 'MFI < 20 — dry-up zone',
    pairsWith: 'up',
    filters: [
      { indicatorId: 'mfi', output: 'value', op: 'lt', value: 20, period: 14 },
    ],
  },
  {
    id: 'strong_trend',
    label: 'Strong trend',
    hint: 'ADX > 25 — trending market',
    pairsWith: 'any',
    filters: [
      { indicatorId: 'adx', output: 'adx', op: 'gt', value: 25, period: 14 },
    ],
  },
  {
    id: 'weak_hands',
    label: 'Weak hands',
    hint: 'MFI < 50 + red close — distribution vibe',
    pairsWith: 'down',
    filters: [
      { indicatorId: 'mfi', output: 'value', op: 'lt', value: 50, period: 14 },
    ],
  },
  {
    id: 'macd_bull',
    label: 'MACD bullish',
    hint: 'Histogram > 0 — momentum up',
    pairsWith: 'up',
    filters: [{ indicatorId: 'macd', output: 'histogram', op: 'gt', value: 0 }],
  },
  {
    id: 'macd_bear',
    label: 'MACD bearish',
    hint: 'Histogram < 0 — momentum down',
    pairsWith: 'down',
    filters: [{ indicatorId: 'macd', output: 'histogram', op: 'lt', value: 0 }],
  },
  {
    id: 'breakout_up',
    label: 'Breakout up',
    hint: 'Close broke range high',
    pairsWith: 'up',
    filters: [
      {
        indicatorId: 'breakout',
        output: 'signal',
        op: 'gt',
        value: 0,
        period: 20,
      },
    ],
  },
  {
    id: 'cipher_bull_div',
    label: 'Cipher B bull div',
    hint: 'Bullish divergence on bar',
    pairsWith: 'up',
    filters: [
      {
        indicatorId: 'cipher_b',
        output: 'divergence_bull',
        op: 'eq',
        value: 1,
      },
    ],
  },
] as const;

/** Creates default indicator filter. */
export function createDefaultIndicatorFilter(): IndicatorFilter {
  return {
    indicatorId: 'rsi',
    output: 'value',
    op: 'lt',
    value: 30,
    period: 14,
  };
}
