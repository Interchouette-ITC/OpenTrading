// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { AppTheme } from '../constants/first-load.defaults';

/** Parses HH:mm to minutes since local midnight. */
export function parseLocalHm(hm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!match) return 0;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return 0;
  return hours * 60 + minutes;
}

/** Returns local minutes since midnight for a Date. */
export function localMinutesSinceMidnight(now: Date): number {
  return now.getHours() * 60 + now.getMinutes();
}

/**
 * Resolves effective theme from auto schedule using browser local time.
 * lightStart: when light begins; darkStart: when dark begins.
 */
export function resolveThemeFromSchedule(
  now: Date,
  lightStart: string,
  darkStart: string,
): AppTheme {
  const current = localMinutesSinceMidnight(now);
  const light = parseLocalHm(lightStart);
  const dark = parseLocalHm(darkStart);

  if (light === dark) {
    return 'light';
  }

  if (light < dark) {
    return current >= light && current < dark ? 'light' : 'dark';
  }

  return current >= dark && current < light ? 'dark' : 'light';
}
