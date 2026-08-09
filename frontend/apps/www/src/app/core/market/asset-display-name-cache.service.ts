// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';
import { symbolToBase, symbolToQuote } from './asset-name.util';
import { ASSET_DISPLAY_NAMES_STORAGE_KEY } from '../constants/storage-keys';

/**
 * Static seeds aligned with backend `QUOTE_ASSET_INFO` so common pairs
 * (e.g. BTCUSDT → Bitcoin / Tether) resolve without waiting on ticker.
 */
const SEEDED_ASSET_NAMES: ReadonlyArray<readonly [string, string]> = [
  ['USDT', 'Tether'],
  ['USDC', 'USD Coin'],
  ['BUSD', 'Binance USD'],
  ['FDUSD', 'First Digital USD'],
  ['TUSD', 'TrueUSD'],
  ['DAI', 'Dai'],
  ['BTC', 'Bitcoin'],
  ['ETH', 'Ethereum'],
  ['EUR', 'Euro'],
  ['GBP', 'British Pound'],
  ['USD', 'US Dollar'],
];

/** In-memory + localStorage cache of asset ticker → display name. */
@Injectable({
  providedIn: 'root',
})
export class AssetDisplayNameCacheService {
  private readonly cache = new Map<string, string>();
  private readonly revision = signal(0);

  /** Bumps when names change; read in computed() for reactive chrome labels. */
  readonly updates = this.revision.asReadonly();

  /** Seeds common names and hydrates from localStorage. */
  constructor() {
    for (const [symbol, name] of SEEDED_ASSET_NAMES) {
      this.cache.set(symbol, name);
    }
    this.loadFromStorage();
  }

  /** Cached display name, or undefined when unknown. */
  getName(assetSymbol: string): string | undefined {
    this.revision();
    const key = normalizeSymbol(assetSymbol);
    if (!key) return undefined;
    return this.cache.get(key);
  }

  /** Stores a display name for an asset ticker (e.g. BTC → Bitcoin). */
  register(assetSymbol: string, displayName: string | null | undefined): void {
    const key = normalizeSymbol(assetSymbol);
    const name = displayName?.trim();
    if (!key || !name) return;
    if (this.cache.get(key) === name) return;
    this.cache.set(key, name);
    this.revision.update((v) => v + 1);
    this.persistToStorage();
  }

  /**
   * Pair label for a trading symbol when both base and quote names are known
   * (e.g. BTCUSDT → "Bitcoin / Tether"). Null when either name is missing —
   * never returns a ticker-code stand-in like "BTC / USDT".
   */
  pairLabel(tradingSymbol: string): string | null {
    this.revision();
    const base = symbolToBase(tradingSymbol);
    const quote = symbolToQuote(tradingSymbol);
    if (!base) return null;
    const baseName = this.cache.get(normalizeSymbol(base));
    if (!baseName) return null;
    if (!quote) return baseName;
    const quoteName = this.cache.get(normalizeSymbol(quote));
    if (!quoteName) return null;
    return `${baseName} / ${quoteName}`;
  }

  private loadFromStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(ASSET_DISPLAY_NAMES_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object') return;
      for (const [key, value] of Object.entries(
        parsed as Record<string, unknown>,
      )) {
        const normalized = normalizeSymbol(key);
        if (!normalized || typeof value !== 'string' || !value.trim()) continue;
        this.cache.set(normalized, value.trim());
      }
    } catch {
      // Ignore corrupt cache.
    }
  }

  private persistToStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const payload: Record<string, string> = {};
      for (const [key, value] of this.cache.entries()) {
        payload[key] = value;
      }
      localStorage.setItem(
        ASSET_DISPLAY_NAMES_STORAGE_KEY,
        JSON.stringify(payload),
      );
    } catch {
      // Ignore quota / private-mode errors.
    }
  }
}

function normalizeSymbol(symbol: string): string {
  return (symbol || '').trim().toUpperCase();
}
