// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import {
  MARKET_PICKER_FLAT_LIST_STORAGE_KEY,
  MARKET_PICKER_LAST_EXCHANGE_STORAGE_KEY,
} from '../constants/storage-keys';

/** Persists market-picker flat-list and last-exchange preferences. */
@Injectable({
  providedIn: 'root',
})
export class MarketPickerPreferencesService {
  /** True when flat-list mode is stored as `'1'`. */
  loadFlatList(): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(MARKET_PICKER_FLAT_LIST_STORAGE_KEY) === '1';
  }

  /** Writes flat-list mode as `'1'` or `'0'`. */
  saveFlatList(value: boolean): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      MARKET_PICKER_FLAT_LIST_STORAGE_KEY,
      value ? '1' : '0',
    );
  }

  /** Last exchange id from storage, or null when missing/invalid. */
  loadLastExchangeId(): number | null {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(MARKET_PICKER_LAST_EXCHANGE_STORAGE_KEY);
    if (!raw) return null;
    const id = Number(raw);
    return Number.isFinite(id) && id > 0 ? id : null;
  }

  /** Persists the last selected exchange id. */
  saveLastExchangeId(exchangeId: number): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      MARKET_PICKER_LAST_EXCHANGE_STORAGE_KEY,
      String(exchangeId),
    );
  }
}
