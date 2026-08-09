// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import type { MarketSearchHit } from '../types/market-search.types';
import { MARKET_PICKER_RECENTS_STORAGE_KEY } from '../constants/storage-keys';

const MAX_RECENTS = 8;

/** Loads and updates recent market-picker hits in localStorage. */
@Injectable({
  providedIn: 'root',
})
export class MarketPickerRecentsService {
  /** Returns up to MAX_RECENTS validated hits from storage. */
  load(): MarketSearchHit[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(MARKET_PICKER_RECENTS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (item): item is MarketSearchHit =>
            typeof item === 'object' &&
            item !== null &&
            typeof (item as MarketSearchHit).symbol === 'string' &&
            typeof (item as MarketSearchHit).exchange_id === 'number' &&
            typeof (item as MarketSearchHit).exchange === 'string',
        )
        .slice(0, MAX_RECENTS);
    } catch {
      return [];
    }
  }

  /** Prepends hit, dedupes by symbol+exchange_id, and caps at MAX_RECENTS. */
  remember(hit: MarketSearchHit): void {
    if (typeof localStorage === 'undefined') return;
    const deduped = [
      hit,
      ...this.load().filter(
        (item) =>
          !(item.symbol === hit.symbol && item.exchange_id === hit.exchange_id),
      ),
    ].slice(0, MAX_RECENTS);
    localStorage.setItem(
      MARKET_PICKER_RECENTS_STORAGE_KEY,
      JSON.stringify(deduped),
    );
  }
}
