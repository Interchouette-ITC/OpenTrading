// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  DEFAULT_CHART_INTERVAL,
  INTERVAL_15M,
  INTERVAL_1H,
  INTERVAL_4H,
} from '../constants/chart.constants';

/** Shared timeframe option used across toolbar, precompute config, and screenshots. */
export interface TimeframeOption {
  /** API interval string (e.g. 1m, 4h, 1d). */
  apiInterval: string;
  /**
   * Toolbar value used by ChartIntervalService / toolbar (e.g. 1, 240, 1D).
   * Undefined for intervals that are not directly selectable from the toolbar (e.g. 6h).
   */
  toolbarValue?: string;
  /** Label shown in UI (e.g. 1m, 4h, D). */
  label: string;
  /** Accessible label for screen readers. */
  ariaLabel: string;
}

/**
 * Canonical timeframe options.
 *
 * This list is the single source of truth for:
 * - Chart toolbar values (via toolbarValue)
 * - API intervals (via apiInterval)
 * - Precomputed data intervals (via apiInterval)
 */
export const TIMEFRAME_OPTIONS: readonly TimeframeOption[] = [
  { apiInterval: '1m', toolbarValue: '1', label: '1m', ariaLabel: '1 minute' },
  { apiInterval: '3m', toolbarValue: '3', label: '3m', ariaLabel: '3 minutes' },
  { apiInterval: '5m', toolbarValue: '5', label: '5m', ariaLabel: '5 minutes' },
  {
    apiInterval: INTERVAL_15M,
    toolbarValue: '15',
    label: INTERVAL_15M,
    ariaLabel: '15 minutes',
  },
  {
    apiInterval: '30m',
    toolbarValue: '30',
    label: '30m',
    ariaLabel: '30 minutes',
  },
  {
    apiInterval: INTERVAL_1H,
    toolbarValue: '60',
    label: INTERVAL_1H,
    ariaLabel: '1 hour',
  },
  { apiInterval: '2h', toolbarValue: '120', label: '2h', ariaLabel: '2 hours' },
  {
    apiInterval: INTERVAL_4H,
    toolbarValue: '240',
    label: INTERVAL_4H,
    ariaLabel: '4 hours',
  },
  // 6h is supported for precomputed data but not directly selectable in the main toolbar.
  { apiInterval: '6h', label: '6h', ariaLabel: '6 hours' },
  { apiInterval: '8h', toolbarValue: '480', label: '8h', ariaLabel: '8 hours' },
  {
    apiInterval: '12h',
    toolbarValue: '720',
    label: '12h',
    ariaLabel: '12 hours',
  },
  { apiInterval: '1d', toolbarValue: '1D', label: 'D', ariaLabel: '1 day' },
  { apiInterval: '1w', toolbarValue: '1W', label: 'W', ariaLabel: '1 week' },
  { apiInterval: '1M', toolbarValue: '1M', label: 'M', ariaLabel: '1 month' },
  { apiInterval: '3M', toolbarValue: '3M', label: '3M', ariaLabel: '3 months' },
] as const;

/**
 * Intervals included in precomputed JSON for candles and per-indicator series.
 * Values must match backend ALL_OHLC_INTERVALS.
 */
export const PRECOMPUTE_INTERVALS = TIMEFRAME_OPTIONS.map(
  (opt) => opt.apiInterval,
) as readonly string[];

/** Toolbar value (e.g. 1D, 1W, 60) to API interval param (e.g. 1d, 1w, 1h). */
export function toolbarValueToApiInterval(value: string): string {
  const match = TIMEFRAME_OPTIONS.find((opt) => opt.toolbarValue === value);
  return match?.apiInterval ?? DEFAULT_CHART_INTERVAL;
}

/** Chart interval value (e.g. 240, 1D) or API interval (e.g. 4h, 1d) to canonical API interval string. */
export function chartTimeframeToInterval(tf: string): string | null {
  const t = tf.trim();
  if (!t) return null;

  // First, match toolbar value (e.g. 60, 1D, 1W).
  const byToolbar = TIMEFRAME_OPTIONS.find((opt) => opt.toolbarValue === t);
  if (byToolbar) return byToolbar.apiInterval;

  // Then, match by API interval itself (e.g. 1d, 1w), case-insensitive.
  const lower = t.toLowerCase();
  const byApi = TIMEFRAME_OPTIONS.find(
    (opt) => opt.apiInterval.toLowerCase() === lower,
  );
  return byApi?.apiInterval ?? null;
}
