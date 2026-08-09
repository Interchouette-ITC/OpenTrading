// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Single owner for browser storage key strings (localStorage / sessionStorage). */

// ——— Session ———
/** Marker that a session exists. */
export const SESSION_MARKER_KEY = 'ot_has_session';

/** localStorage key for the signed JWT session token. */
export const SESSION_TOKEN_KEY = 'ot_session_token';

// ——— Legal ———
export const LEGAL_ACCEPTANCE_STORAGE_KEY = 'ot_legal_acceptance';

// ——— Alerts ———
export const ALERT_RECENT_EXPANDED_STORAGE_KEY =
  'open-trading.alerts.recent-expanded';

/** localStorage key enabling alert debug dumps (`'1'`). */
export const ALERT_DEBUG_STORAGE_KEY = 'open-trading.alert-debug';

// ——— Chart ———
/** localStorage key for selected chart interval. */
export const CHART_INTERVAL_STORAGE_KEY = 'chart-interval';

/** localStorage key enabling chart load debug dumps (`'1'`). */
export const CHART_LOAD_DEBUG_STORAGE_KEY = 'open-trading.chart-load-debug';

/** localStorage key for persisted price-scale Y ranges. */
export const CHART_PRICE_SCALE_RANGE_STORAGE_KEY =
  'open-trading.chart.price-scale-range';

/** localStorage key prefix for price-scale Y lock state. */
export const CHART_PRICE_SCALE_LOCK_STORAGE_PREFIX =
  'open-trading.chart.price-scale-lock';

/** localStorage key for per-section price candle mode. */
export const PRICE_CANDLE_MODE_STORAGE_KEY =
  'open-trading.center-sections.price-candle-mode';

/** localStorage key for center sections layout. */
export const CENTER_SECTIONS_LAYOUT_STORAGE_KEY =
  'open-trading.center-sections.layout';

// ——— Detail / widgetbar ———
export const DETAIL_SELECTION_STORAGE_KEY =
  'open-trading.widgetbar.detail-selection';

export const DETAIL_CHART_TAB_STORAGE_KEY = 'open-trading.detail.chart-tab';

export const DETAIL_ORDER_BOOK_EXPANDED_STORAGE_KEY =
  'open-trading.detail.order-book-expanded';

/** localStorage key for information panel expand (`'1'` / `'0'`). */
export const DETAIL_PANEL_EXPANDED_STORAGE_KEY = 'open-trading.detail.expanded';

export const ORDER_BOOK_CUMULATIVE_STORAGE_KEY =
  'open-trading.detail.order-book-cumulative';

export const ORDER_BOOK_TICK_GROUP_STORAGE_KEY =
  'open-trading.detail.order-book-tick-group';

export const WIDGETBAR_LAYOUT_STORAGE_KEY =
  'open-trading.widgetbar.layout-settings';

/** localStorage key enabling Information / widgetbar layout console dumps (`'1'`). */
export const SIDEBAR_LAYOUT_DEBUG_STORAGE_KEY =
  'open-trading.sidebar-layout-debug';

/** localStorage key enabling `ot:ob-layout` orientation / bucket logs (`'1'`). */
export const OB_LAYOUT_DEBUG_STORAGE_KEY = 'open-trading.ob-layout-debug';

export const WATCHLIST_SORT_STORAGE_KEY =
  'open-trading.widgetbar.watchlist-sort';

export const WATCHLIST_ACTIVE_LIST_STORAGE_KEY =
  'open-trading.widgetbar.watchlist-active-list-id';

// ——— Theme / display ———
export const DISPLAY_SETTINGS_STORAGE_KEY = 'open-trading.ui.display-settings';

// ——— Market picker ———
export const MARKET_PICKER_RECENTS_STORAGE_KEY = 'market-picker-recents';

export const MARKET_PICKER_POPULAR_STORAGE_PREFIX = 'market-picker-popular-v5';

export const MARKET_PICKER_FLAT_LIST_STORAGE_KEY = 'market-picker-flat-list';

export const MARKET_PICKER_LAST_EXCHANGE_STORAGE_KEY =
  'market-picker-last-exchange';

// ——— Assets ———
export const ASSET_IMAGE_URLS_STORAGE_KEY = 'ot-asset-image-urls';

/** localStorage key for asset ticker → display name cache. */
export const ASSET_DISPLAY_NAMES_STORAGE_KEY = 'ot-asset-display-names';

// ——— Screenshots ———
export const SCREENSHOT_SELECTION_STORAGE_KEY = 'app-screenshot-selection';

export const SCREENSHOT_FROM_DATA_STORAGE_KEY =
  'app-screenshot-from-data-selection';

// ——— Shell / feedback ———
export const PRECOMPUTE_CONFIG_STORAGE_KEY = 'tp_precompute_config_v2';

/** sessionStorage key for last feedback submit timestamp. */
export const FEEDBACK_LAST_SUBMIT_STORAGE_KEY =
  'opentrading-feedback-last-submit';

// ——— LLM preferences ———
export const LLM_ROLE_PREFS_STORAGE_KEY = 'tp_llm_role_prefs';

/** Prefix for per-provider model list cache (`${prefix}${provider}`). */
export const LLM_MODELS_CACHE_STORAGE_PREFIX = 'tp_llm_models_v6_';

/** Builds the localStorage key for a provider model-list cache. */
export function llmModelsCacheStorageKey(provider: string): string {
  return `${LLM_MODELS_CACHE_STORAGE_PREFIX}${provider}`;
}

// ——— AI chat conversation (prefixes; suffix is symbol / id) ———
export const AI_CHAT_DRAFT_STORAGE_PREFIX = 'tp_chat_draft_';
export const AI_CHAT_REQUEST_PLAN_STORAGE_PREFIX = 'tp_chat_request_plan_';
export const AI_CHAT_REQUEST_PATTERN_RECO_STORAGE_PREFIX =
  'tp_chat_request_pattern_reco_';
export const AI_CHAT_REQUEST_RICH_PATTERN_EXPORT_STORAGE_PREFIX =
  'tp_chat_request_rich_pattern_export_';
export const AI_CHAT_REQUEST_PATTERN_ILLUSTRATION_STORAGE_PREFIX =
  'tp_chat_request_pattern_illustration_';
export const AI_CHAT_CONV_PROVIDER_STORAGE_PREFIX = 'tp_chat_llm_provider_';
export const AI_CHAT_CONV_FINANCE_PROVIDER_STORAGE_PREFIX =
  'tp_chat_llm_finance_provider_';
export const AI_CHAT_CONV_VISION_PROVIDER_STORAGE_PREFIX =
  'tp_chat_llm_vision_provider_';
export const AI_CHAT_CONV_MODEL_STORAGE_PREFIX = 'tp_chat_llm_model_';
export const AI_CHAT_CONV_FINANCE_MODEL_STORAGE_PREFIX =
  'tp_chat_llm_finance_model_';
export const AI_CHAT_CONV_VISION_MODEL_STORAGE_PREFIX =
  'tp_chat_llm_vision_model_';
