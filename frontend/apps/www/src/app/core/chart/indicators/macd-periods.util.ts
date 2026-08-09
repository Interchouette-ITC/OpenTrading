// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * MACD period selection used by both in-view and export charts.
 * Currently always 12/26/9 EMA on close.
 */
export interface MacdPeriods {
  fast: number;
  slow: number;
  signal: number;
}

/** Returns fixed MACD periods (interval reserved for future variation). */
export function macdPeriodsForInterval(_interval: string): MacdPeriods {
  void _interval;
  return { fast: 12, slow: 26, signal: 9 };
}
