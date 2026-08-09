// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { LocalStorageService } from '../../shell/local-storage.service';
import { CHART_PRICE_SCALE_RANGE_STORAGE_KEY } from '../../constants/storage-keys';

export type ChartPriceScaleKey =
  | 'price'
  | 'volume'
  | 'macd'
  | 'rsi'
  | 'mfi'
  | 'stochRsi'
  | 'cipherB'
  | 'bollinger'
  | 'atr'
  | 'adx'
  | 'breakout'
  | 'cmf'
  | 'cumulativeVolume'
  | 'vwap'
  | 'eom'
  | 'nviPvi';

export interface PriceScaleRange {
  from: number;
  to: number;
}

function isValidRange(value: unknown): value is PriceScaleRange {
  return (
    value != null &&
    typeof (value as PriceScaleRange).from === 'number' &&
    typeof (value as PriceScaleRange).to === 'number' &&
    (value as PriceScaleRange).from < (value as PriceScaleRange).to
  );
}

/** Storage key for one chart: "price:BTCUSDT:1" or "price:BTCUSDT:1:3M" when interval is set (so 3M does not reuse 1D range). */
function storageKey(
  key: ChartPriceScaleKey,
  symbol: string,
  exchangeId: number,
  interval?: string,
): string {
  const base = `${key}:${symbol}:${exchangeId}`;
  return interval ? `${base}:${interval}` : base;
}

/** Stored ranges by composite key (chartKey:symbol:exchangeId). */
type Stored = Record<string, PriceScaleRange>;

/** Stores and retrieves visible price-axis range per chart type, symbol and exchange. */
@Injectable({
  providedIn: 'root',
})
export class ChartPriceScalePersistenceService {
  private readonly storage = inject(LocalStorageService);

  /** Returns the stored visible price range for the chart key, or null. */
  getSavedRange(
    key: ChartPriceScaleKey,
    symbol: string,
    exchangeId: number,
    interval?: string,
  ): PriceScaleRange | null {
    if (!symbol) return null;
    const stored = this.storage.get<Stored | null>(
      CHART_PRICE_SCALE_RANGE_STORAGE_KEY,
      null,
    );
    if (!stored || typeof stored !== 'object') return null;
    const value = stored[storageKey(key, symbol, exchangeId, interval)];
    return isValidRange(value) ? value : null;
  }

  /** Persists the visible price range for the chart key when valid. */
  saveRange(
    key: ChartPriceScaleKey,
    range: PriceScaleRange,
    symbol: string,
    exchangeId: number,
    interval?: string,
  ): void {
    if (!symbol || !isValidRange(range)) return;
    const stored =
      this.storage.get<Stored | null>(
        CHART_PRICE_SCALE_RANGE_STORAGE_KEY,
        null,
      ) ?? ({} as Stored);
    const next: Stored = {
      ...stored,
      [storageKey(key, symbol, exchangeId, interval)]: range,
    };
    this.storage.set(CHART_PRICE_SCALE_RANGE_STORAGE_KEY, next);
  }

  /** Removes the stored price range for the given chart so next load uses full data range. */
  clearSavedRange(
    key: ChartPriceScaleKey,
    symbol: string,
    exchangeId: number,
    interval?: string,
  ): void {
    if (!symbol) return;
    const stored = this.storage.get<Stored | null>(
      CHART_PRICE_SCALE_RANGE_STORAGE_KEY,
      null,
    );
    if (!stored || typeof stored !== 'object') return;
    const k = storageKey(key, symbol, exchangeId, interval);
    if (!(k in stored)) return;
    const next = { ...stored };
    delete next[k];
    this.storage.set(CHART_PRICE_SCALE_RANGE_STORAGE_KEY, next);
  }
}
