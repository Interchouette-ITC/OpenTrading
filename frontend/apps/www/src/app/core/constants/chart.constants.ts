// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** OHLC limit for seasonal heatmap (1d candles). */
export const SEASONAL_OHLC_LIMIT = 1000;

/** Calendar days per year (day-of-year axis, e.g. seasonal chart). */
export const CALENDAR_DAYS_PER_YEAR = 365;

/** Minimum points per year to show a seasonal series. */
export const MIN_POINTS_PER_YEAR = 30;

/** Fallback width (px) when chart container has no size. */
export const CHART_FALLBACK_WIDTH = 200;

/** Fallback height (px) when chart container has no size. */
export const CHART_FALLBACK_HEIGHT = 160;

/** Milliseconds per second (Unix timestamp conversion). */
export const MS_PER_SEC = 1000;

/** Milliseconds per calendar day (day-of-year computation). */
export const MS_PER_DAY = 24 * 60 * 60 * MS_PER_SEC;

/** Pixels per rem (browser default); used to convert px to rem for layout. */
export const PX_PER_REM = 16;

/** RSI/MFI/Stoch-RSI midline (50). */
export const INDICATOR_MID_LEVEL = 50;

/** RSI/MFI/Stoch-RSI overbought zone (80). */
export const INDICATOR_OVERBOUGHT_LEVEL = 80;

/** Default API interval when none is selected (1d). */
export const DEFAULT_CHART_INTERVAL = '1d';

/** API interval literals for fixed chart tabs (detail trend views). */
export const INTERVAL_1D = '1d';
export const INTERVAL_4H = '4h';
export const INTERVAL_1H = '1h';
export const INTERVAL_15M = '15m';

/** Candle limit for 1d trend chart in detail view. */
export const TREND_1D_LIMIT = 24;

/** Candle limit for 4h trend chart (weekly view) in detail view. */
export const TREND_WEEK_4H_LIMIT = 42;

/** Debounce delay (ms) for chart resize before re-running layout. */
export const CHART_RESIZE_DEBOUNCE_MS = 2000;

/** Default OHLC limit for center sections charts (candles per series). */
export const CENTER_SECTIONS_OHLC_LIMIT = 3650;

/** Delay before REST fallback when WS candles are unavailable in center sections (ms). */
export const CENTER_SECTIONS_REST_FALLBACK_DELAY_MS = 350;

/** Minimum height (px) for trend/seasonal chart containers. */
export const MIN_CHART_HEIGHT = 56;

/** Refresh interval (ms) for trend chart OHLC. */
export const TREND_REFRESH_MS = 120_000;

/** CSS selector for the price chart plot container element. */
export const PRICE_CHART_CONTAINER_SELECTOR = '.price-chart__container';

/** Rightmost width (px) of chart treated as Y-axis zone for context menu; 5rem in px. */
export const CHART_Y_AXIS_ZONE_PX = 5 * PX_PER_REM;

/** Minimum right price-scale width (px) passed to lightweight-charts `minimumWidth`. */
export const CHART_RIGHT_PRICE_SCALE_MIN_WIDTH = 70;

/** Logical bars of empty space past the last bar (`timeScale.rightOffset`). */
export const CHART_RIGHT_OFFSET_BARS = 10;
