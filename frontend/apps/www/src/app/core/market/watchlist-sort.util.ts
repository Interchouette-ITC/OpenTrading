// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { WatchlistItem } from './watchlist.service';
import { WATCHLIST_SORT_STORAGE_KEY } from '../constants/storage-keys';

export type SortColumn =
  | 'symbol'
  | 'last_price'
  | 'change_rolling'
  | 'change_rolling_percent'
  | 'change'
  | 'change_percent';
export type SortDirection = 'asc' | 'desc';

export interface SortState {
  column: SortColumn;
  direction: SortDirection;
}

/** Reads sort column/direction from localStorage, or default symbol asc. */
export function loadSortFromStorage(): SortState {
  const stored = localStorage.getItem(WATCHLIST_SORT_STORAGE_KEY);
  if (stored) {
    try {
      const parsed = JSON.parse(stored) as SortState;
      if (
        [
          'symbol',
          'last_price',
          'change_rolling',
          'change_rolling_percent',
          'change',
          'change_percent',
        ].includes(parsed.column) &&
        ['asc', 'desc'].includes(parsed.direction)
      ) {
        return parsed;
      }
    } catch {
      // ignore
    }
  }
  return { column: 'symbol', direction: 'asc' };
}

/** Persists sort column/direction to localStorage. */
export function saveSortToStorage(state: SortState): void {
  localStorage.setItem(WATCHLIST_SORT_STORAGE_KEY, JSON.stringify(state));
}

/** Returns a new array sorted by column and direction. */
export function sortItems(
  items: WatchlistItem[],
  column: SortColumn,
  direction: SortDirection,
): WatchlistItem[] {
  const sorted = [...items].sort((a, b) => {
    let comparison = 0;
    switch (column) {
      case 'symbol':
        comparison = a.symbol.localeCompare(b.symbol);
        break;
      case 'last_price':
        comparison = a.price - b.price;
        break;
      case 'change_rolling':
        comparison = (a.changeRolling24h ?? 0) - (b.changeRolling24h ?? 0);
        break;
      case 'change_rolling_percent':
        comparison =
          (a.changePercentRolling24h ?? 0) - (b.changePercentRolling24h ?? 0);
        break;
      case 'change':
        comparison = (a.changeMidnight ?? 0) - (b.changeMidnight ?? 0);
        break;
      case 'change_percent':
        comparison =
          (a.changePercentMidnight ?? 0) - (b.changePercentMidnight ?? 0);
        break;
    }
    return direction === 'asc' ? comparison : -comparison;
  });
  return sorted;
}
