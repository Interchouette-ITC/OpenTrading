// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API_PREFIX } from '../constants/api.constants';
import { PRECOMPUTE_INTERVALS } from '../types/timeframe.types';

export interface ExchangeEntry {
  exchange_id: number;
  exchange: string;
  supported_market_types?: string[];
  supported_intervals?: string[];
  capabilities?: {
    bulk_ticker_24h: boolean;
    ws_bid_ask: boolean;
    native_long_period_candles: boolean;
    order_book?: boolean;
  };
  trade_url_template?: string;
  symbol_format?:
    | 'concat'
    | 'hyphen'
    | 'slash'
    | 'lowercase_slash'
    | 'underscore';
}

/** Fetches exchanges once from API and caches; use for dropdowns and labels. */
@Injectable({
  providedIn: 'root',
})
export class ExchangeService {
  private readonly http = inject(HttpClient);
  private readonly cache = signal<ExchangeEntry[] | null>(null);
  /** Shared in-flight load so parallel callers do not each GET `/markets/exchanges`. */
  private loadPromise: Promise<ExchangeEntry[]> | null = null;

  readonly exchanges = computed(() => this.cache());

  /** Loads exchanges from API once; subsequent calls return cached. */
  async load(): Promise<ExchangeEntry[]> {
    const cur = this.cache();
    if (cur) return cur;
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = firstValueFrom(
      this.http.get<ExchangeEntry[]>(`${API_PREFIX}/markets/exchanges`),
    )
      .catch(() => [] as ExchangeEntry[])
      .then((list) => {
        this.cache.set(Array.isArray(list) ? list : []);
        return this.cache() ?? [];
      })
      .finally(() => {
        this.loadPromise = null;
      });
    return this.loadPromise;
  }

  /** Label for exchange id; call load() first. Returns id as string if unknown. */
  getLabel(exchangeId: number): string {
    const list = this.cache();
    const entry = list?.find((e) => e.exchange_id === exchangeId);
    return entry?.exchange ?? String(exchangeId);
  }

  /** Registry entry for exchange id; call load() first. */
  entryFor(exchangeId: number): ExchangeEntry | undefined {
    return this.cache()?.find((e) => e.exchange_id === exchangeId);
  }

  /** Comma-separated exchange labels for search UI copy. */
  searchLabel(): string {
    const list = this.cache();
    if (!list?.length) return 'exchanges';
    return list.map((e) => e.exchange).join(', ');
  }

  /** Supported OHLC API intervals for exchange; falls back to full precompute list while loading. */
  supportedIntervalsFor(exchangeId: number): ReadonlySet<string> {
    const entry = this.cache()?.find((e) => e.exchange_id === exchangeId);
    const intervals = entry?.supported_intervals;
    if (intervals && intervals.length > 0) {
      return new Set(intervals);
    }
    return new Set(PRECOMPUTE_INTERVALS);
  }

  /** True when the exchange registry exposes live order book depth. */
  orderBookSupported(exchangeId: number): boolean {
    const entry = this.cache()?.find((e) => e.exchange_id === exchangeId);
    if (!entry?.capabilities) return true;
    return entry.capabilities.order_book !== false;
  }
}
