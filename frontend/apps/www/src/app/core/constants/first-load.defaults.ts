// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { CenterSectionLayout } from '../types/center-chart.types';
import type { DetailSelection } from '../market/detail.service';
import { DEFAULT_MARKET_TYPE } from '../market/market-type.util';

import type { LlmProviderId } from './llm-providers.constants';
import { DEFAULT_LLM_PROVIDER } from './llm-providers.constants';

/** Default LLM provider id on first load. */
export const FIRST_LOAD_LLM_PROVIDER: LlmProviderId = DEFAULT_LLM_PROVIDER;

export const DEFAULT_DETAIL_SELECTION: DetailSelection = {
  symbol: 'BTCUSDT',
  exchangeId: 1,
  exchange: 'Binance',
  marketType: DEFAULT_MARKET_TYPE,
};

export const DEFAULT_CENTER_SECTIONS: CenterSectionLayout[] = [
  { id: '0', heightRatio: 0.38, chartType: 'price' },
  { id: '1', heightRatio: 0.1, chartType: 'volume' },
  { id: '2', heightRatio: 0.12, chartType: 'macd' },
  { id: '3', heightRatio: 0.14, chartType: 'rsi' },
  { id: '4', heightRatio: 0.14, chartType: 'mfi' },
  { id: '5', heightRatio: 0.12, chartType: 'patternReco' },
];

export const DEFAULT_LAST_CHART_TYPE = 'rsi' as const;

export const DEFAULT_WIDGETBAR_WIDTH_PX = 545;

/** Root font size assumption for rem ↔ px layout math. */
export const LAYOUT_REM_BASE_PX = 16;

export const DEFAULT_DETAIL_WIDGET_ID = 'detail.default';

/** Shared collapsed section header height (order book + information chrome). */
export const SECTION_HEADER_HEIGHT_REM = 2.5;

/** Lower clamp for detail panel height, in rem (fixed two-line chrome floor). */
export const DETAIL_PANEL_MIN_HEIGHT_REM = 7.25;

/**
 * First-load expanded Information rem when layout storage has no height.
 * Matches typical content-fit height (vertical e2e) so loading reserves the
 * same slot and does not jump when ticker body arrives.
 */
export const DEFAULT_DETAIL_PANEL_HEIGHT_REM = 41;

/** Collapsed information panel header row height. */
export const DETAIL_PANEL_COLLAPSED_HEIGHT_REM = SECTION_HEADER_HEIGHT_REM;

/** Default information panel expand state. */
export const DEFAULT_DETAIL_PANEL_EXPANDED = true;

export const DEFAULT_ORDERBOOK_WIDGET_ID = 'orderbook.default';

/** Collapsed order book header row height. */
export const ORDERBOOK_COLLAPSED_HEIGHT_REM = SECTION_HEADER_HEIGHT_REM;

/**
 * Expanded order book walls floor (header + Offer/Demand chrome). Depth below
 * folds under the slot bottom.
 */
export const ORDERBOOK_EXPANDED_MIN_HEIGHT_REM = 6.5;

/**
 * Minimum expanded order book height that keeps Mid chrome in the painted slot
 * when opening into ob-leftover under expanded detail. Surplus mid stays as
 * leftover for move-only drag.
 */
export const ORDERBOOK_EXPANDED_BODY_MIN_HEIGHT_REM = 22;

/** Minimum watchlist height (CSS-first; keep in sync with sidebar SCSS). */
export const WATCHLIST_MIN_HEIGHT_REM = 6;

export const DEFAULT_ALERT_RECENT_WIDGET_ID = 'alertRecent.default';

/** Default recent firings panel height when unset. */
export const DEFAULT_ALERT_RECENT_HEIGHT_REM = 10;

/** Collapsed recent firings header row height (section-header chrome). */
export const ALERT_RECENT_COLLAPSED_HEIGHT_REM = 2.5;

/** Minimum expanded Recent slot: header plus 75 / LAYOUT_REM_BASE_PX body. */
export const ALERT_RECENT_MIN_HEIGHT_REM =
  ALERT_RECENT_COLLAPSED_HEIGHT_REM + 75 / LAYOUT_REM_BASE_PX;

/** Detail panel chart tab index: 4 = Yearly. */
export const DEFAULT_DETAIL_CHART_TAB = 4;

export const DEFAULT_DETAIL_ORDER_BOOK_EXPANDED = false;

/** Default tick grouping mode for the order book panel. */
export const DEFAULT_ORDER_BOOK_TICK_GROUP = '1' as const;

export type AppTheme = 'dark' | 'light';

export type ThemeMode = 'dark' | 'light' | 'auto';

export type ClockDisplayMode = 'utc' | 'local' | 'custom';

/** Optional chrome base hex per resolved theme; omit = token defaults. */
export interface ChromeColorSettings {
  dark?: string;
  light?: string;
}

export interface DisplaySettings {
  themeMode: ThemeMode;
  /** Local HH:mm when light theme begins (auto mode). */
  lightStart: string;
  /** Local HH:mm when dark theme begins (auto mode). */
  darkStart: string;
  clockMode: ClockDisplayMode;
  /** IANA timezone when clockMode is custom. */
  clockTimeZone?: string;
  /** Optional chrome base hex per AppTheme. */
  chromeColor?: ChromeColorSettings;
}

export const DEFAULT_LIGHT_START = '08:00';

export const DEFAULT_DARK_START = '20:00';

/** Default section-header fill hex per theme when chromeColor is unset. */
export const DEFAULT_CHROME_SURFACE: Record<AppTheme, string> = {
  dark: '#1e222d',
  light: '#f2f2f2',
};

export const DEFAULT_DISPLAY_SETTINGS: DisplaySettings = {
  themeMode: 'auto',
  lightStart: DEFAULT_LIGHT_START,
  darkStart: DEFAULT_DARK_START,
  clockMode: 'utc',
};
