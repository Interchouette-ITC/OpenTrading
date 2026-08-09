// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { AppTheme } from './first-load.defaults';

/**
 * Canonical palette: one place for chart/indicator hex values.
 * All other exports derive from here so colors stay consistent.
 */
const CHART_PALETTE = {
  red: '#ff5252',
  blue: '#2962ff',
  teal: '#26a69a',
  orange: '#ff9800',
  orangeAlt: '#ff6d00',
  purple: '#9c27b0',
  purpleViolet: '#8b5cf6',
  violet: '#7c4dff',
  cyan: '#00bcd4',
  yellow: '#f0b429',
  blueLight: '#4dabf7',
  white: '#ffffff',
  gray: '#6b7280',
  histogramUp: '#b2dfdb',
  histogramDown: '#ffcdd2',
} as const;

/** Theme-dependent layout colors for lightweight-charts. */
export interface ChartThemeColors {
  layoutText: string;
  grid: string;
  scaleBorder: string;
  axisLabel: string;
  refLine: string;
  refLineMid: string;
}

const DARK_CHART_THEME: ChartThemeColors = {
  layoutText: CHART_PALETTE.gray,
  grid: 'rgba(107, 114, 128, 0.18)',
  scaleBorder: 'rgba(0, 0, 0, 0.12)',
  axisLabel: CHART_PALETTE.white,
  refLine: 'rgba(255, 255, 255, 0.28)',
  refLineMid: 'rgba(255, 255, 255, 0.38)',
};

const LIGHT_CHART_THEME: ChartThemeColors = {
  layoutText: '#787b86',
  grid: 'rgba(107, 114, 128, 0.12)',
  scaleBorder: 'rgba(0, 0, 0, 0.08)',
  axisLabel: '#131722',
  refLine: 'rgba(19, 23, 34, 0.2)',
  refLineMid: 'rgba(19, 23, 34, 0.3)',
};

/** Returns layout/grid/scale colors for the given app theme. */
export function getChartThemeColors(theme: AppTheme): ChartThemeColors {
  return theme === 'light' ? LIGHT_CHART_THEME : DARK_CHART_THEME;
}

/** Canonical up/down colors for prices and volume (and related charts). */
export const TP_UP = CHART_PALETTE.teal;
export const TP_DOWN = CHART_PALETTE.red;
/** Offer (Ask) price line and label; distinct from down so ask is orange. */
export const TP_ASK = CHART_PALETTE.orange;

/** Bullish pattern shape lines. */
export const PATTERN_SHAPE_BULLISH_COLOR = CHART_PALETTE.teal;
/** Bearish pattern shape lines. */
export const PATTERN_SHAPE_BEARISH_COLOR = CHART_PALETTE.red;
/** Neutral pattern shape lines. */
export const PATTERN_SHAPE_NEUTRAL_COLOR = CHART_PALETTE.yellow;
/** Pattern horizontal support/resistance levels. */
export const PATTERN_LEVEL_COLOR = CHART_PALETTE.cyan;
/** Pattern target price lines (reco). */
export const PATTERN_TARGET_COLOR = CHART_PALETTE.teal;
/** Pattern invalidation price lines (reco). */
export const PATTERN_INVALIDATION_COLOR = CHART_PALETTE.red;
/** Trading plan bullish (LONG) target price lines. */
export const PLAN_TARGET_BULLISH_COLOR = TP_UP;
/** Trading plan bearish (SHORT) target price lines. */
export const PLAN_TARGET_BEARISH_COLOR = CHART_PALETTE.purple;
/** Trading plan invalidation price lines. */
export const PLAN_INVALIDATION_COLOR = TP_DOWN;
/** Trading plan entry price lines. */
export const PLAN_ENTRY_COLOR = CHART_PALETTE.blueLight;
/** Trading plan entry zone fill between two entry levels. */
export const PLAN_ENTRY_ZONE_FILL = 'rgba(77, 171, 247, 0.18)';

/** Reference line color for indicator zone boundaries (e.g. RSI 70/30). */
export const CHART_REF_LINE_COLOR = DARK_CHART_THEME.refLine;
/** Reference line color for mid-level (e.g. RSI 50). */
export const CHART_REF_LINE_MID_COLOR = DARK_CHART_THEME.refLineMid;

/** Price MA (EMA) line color. */
export const PRICE_EMA_LINE_COLOR = CHART_PALETTE.yellow;
/** Volume MA line color. */
export const VOLUME_MA_LINE_COLOR = CHART_PALETTE.blueLight;

/** Bollinger Bands: upper/lower line color (palette orange, 0.9 alpha). */
export const BOLLINGER_UPPER_LOWER_COLOR = 'rgba(255, 152, 0, 0.9)';
/** Bollinger Bands: middle line color (palette purple, 0.9 alpha). */
export const BOLLINGER_MIDDLE_COLOR = 'rgba(156, 39, 176, 0.9)';

/** Indicator zone fill (RSI, MFI, Stoch-RSI, Cipher B overbought/oversold); palette purpleViolet. */
export const INDICATOR_ZONE_PURPLE = 'rgba(139, 92, 246, 0.14)';

/** MACD chart: line and histogram tint colors. */
export const MACD_LINE_COLOR = CHART_PALETTE.blue;
export const MACD_SIGNAL_LINE_COLOR = CHART_PALETTE.orangeAlt;
export const MACD_HISTOGRAM_TINT_UP = CHART_PALETTE.histogramUp;
export const MACD_HISTOGRAM_TINT_DOWN = CHART_PALETTE.histogramDown;

/** Watchlist list-type bullet color (purple; index 4). */
const WATCHLIST_COLOR_PURPLE = CHART_PALETTE.purple;

/** Palette for watchlist list bullets; index 0 = official red, index 2 = official green. */
export const WATCHLIST_COLORS: readonly string[] = [
  TP_DOWN,
  MACD_LINE_COLOR,
  TP_UP,
  TP_ASK,
  WATCHLIST_COLOR_PURPLE,
] as const;

/** Re-export palette for indicator constants and other single-source use. */
export { CHART_PALETTE };
