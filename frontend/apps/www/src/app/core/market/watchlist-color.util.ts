// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { WATCHLIST_COLORS } from '../constants/colors';

/** Returns the color index (0..length-1) for a list; clamps to valid range. */
export function getWatchlistColorIndex(list: { color_index?: number }): number {
  const i = list.color_index ?? 0;
  return i >= 0 && i < WATCHLIST_COLORS.length ? i : 0;
}
