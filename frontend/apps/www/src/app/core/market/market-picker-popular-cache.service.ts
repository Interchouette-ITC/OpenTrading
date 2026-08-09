// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import type { MarketSearchHit } from '../types/market-search.types';

import { MARKET_PICKER_DEFAULT_SPOT_QUOTE } from '../enums/quote-currency.enum';
import { MARKET_PICKER_POPULAR_STORAGE_PREFIX } from '../constants/storage-keys';

/** Caches popular market-picker hits per quote currency in localStorage. */
@Injectable({
  providedIn: 'root',
})
export class MarketPickerPopularCacheService {
  /** Loads cached hits for the quote, or []. */
  load(quote: string): MarketSearchHit[] {
    if (typeof localStorage === 'undefined') return [];
    try {
      const raw = localStorage.getItem(this.storageKey(quote));
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is MarketSearchHit =>
          typeof item === 'object' &&
          item !== null &&
          typeof (item as MarketSearchHit).symbol === 'string' &&
          typeof (item as MarketSearchHit).exchange_id === 'number' &&
          typeof (item as MarketSearchHit).exchange === 'string',
      );
    } catch {
      return [];
    }
  }

  /** Writes hits for the quote when the list is non-empty. */
  save(quote: string, hits: MarketSearchHit[]): void {
    if (typeof localStorage === 'undefined' || hits.length === 0) return;
    localStorage.setItem(this.storageKey(quote), JSON.stringify(hits));
  }

  private storageKey(quote: string): string {
    return `${MARKET_PICKER_POPULAR_STORAGE_PREFIX}:${quote.trim().toUpperCase() || MARKET_PICKER_DEFAULT_SPOT_QUOTE}`;
  }
}
