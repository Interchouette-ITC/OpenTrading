// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, shareReplay } from 'rxjs';
import { catchError, finalize, map, tap } from 'rxjs/operators';
import { API_PREFIX } from '../../constants/api.constants';
import { DEFAULT_CHART_INTERVAL } from '../../constants/chart.constants';
import type { MarketType } from '../../market/market-type.util';
import { openTimeMsToUtcTimestamp } from '../sync/chart-time.util';

/** Single OHLC candle from API. */
export interface OhlcCandle {
  open_time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

/** Point for sparkline/trend: time (Unix s) and value (e.g. close price). */
export interface ChartPoint {
  time: number;
  value: number;
}

interface OhlcCacheEntry {
  limit: number;
  candles: OhlcCandle[];
}

interface OhlcInflightEntry {
  limit: number;
  shared$: Observable<OhlcCandle[]>;
}

interface OhlcCoalesceWaiter {
  limit: number;
  next: (candles: OhlcCandle[]) => void;
  complete: () => void;
}

interface OhlcCoalesceEntry {
  maxLimit: number;
  symbol: string;
  exchangeId: number;
  marketType: MarketType;
  interval: string;
  waiters: OhlcCoalesceWaiter[];
  scheduled: boolean;
}

/**
 * Fetches OHLC data for charts. Use for detail-panel trend and future
 * Lightweight-charts. Backend requires exchange_id.
 */
@Injectable({
  providedIn: 'root',
})
export class ChartService {
  private readonly http = inject(HttpClient);
  private readonly ohlcCache = new Map<string, OhlcCacheEntry>();
  private readonly ohlcInflight = new Map<string, OhlcInflightEntry>();
  private readonly ohlcCoalesce = new Map<string, OhlcCoalesceEntry>();

  /**
   * Fetches OHLC candles for the given symbol and exchange.
   * Session load cache: one HTTP per key at the largest requested limit;
   * smaller limits reuse a tail slice. No TTL / periodic bust.
   */
  getOhlc(
    symbol: string,
    exchangeId: number,
    marketType: MarketType,
    interval = DEFAULT_CHART_INTERVAL,
    limit = 30,
  ): Observable<OhlcCandle[]> {
    const key = ChartService.ohlcCacheKey(
      symbol,
      exchangeId,
      marketType,
      interval,
    );

    const cached = this.ohlcCache.get(key);
    if (cached && cached.limit >= limit) {
      return of(ChartService.sliceTail(cached.candles, limit));
    }
    const inflight = this.ohlcInflight.get(key);
    if (inflight && inflight.limit >= limit) {
      return inflight.shared$.pipe(
        map((candles) => ChartService.sliceTail(candles, limit)),
      );
    }

    return new Observable<OhlcCandle[]>((subscriber) => {
      let entry = this.ohlcCoalesce.get(key);
      if (!entry) {
        entry = {
          maxLimit: limit,
          symbol,
          exchangeId,
          marketType,
          interval,
          waiters: [],
          scheduled: false,
        };
        this.ohlcCoalesce.set(key, entry);
      } else {
        entry.maxLimit = Math.max(entry.maxLimit, limit);
      }
      entry.waiters.push({
        limit,
        next: (candles) => subscriber.next(candles),
        complete: () => subscriber.complete(),
      });
      if (!entry.scheduled) {
        entry.scheduled = true;
        queueMicrotask(() => this.flushOhlcCoalesce(key));
      }
    });
  }

  /** Daily OHLC for the given symbol and limit (interval fixed to 1d). */
  getOhlcDaily(
    symbol: string,
    exchangeId: number,
    limit: number,
    marketType: MarketType,
  ): Observable<OhlcCandle[]> {
    return this.getOhlc(
      symbol,
      exchangeId,
      marketType,
      DEFAULT_CHART_INTERVAL,
      limit,
    );
  }

  /**
   * Fetches period performance (1D, 1W, 1M, 3M, 6M, 1Y) from backend. Single source of truth; no client-side calculation.
   */
  getPerformance(
    symbol: string,
    exchangeId: number,
    marketType: MarketType,
  ): Observable<Record<string, number>> {
    const url = `${API_PREFIX}/markets/${encodeURIComponent(symbol)}/performance`;
    return this.http
      .get<Record<string, number>>(url, {
        params: { exchange_id: exchangeId, market_type: marketType },
      })
      .pipe(catchError(() => of({})));
  }

  /**
   * Fetches OHLC and maps to chart points (time in seconds, value = close).
   * Sorted by time ascending for drawing.
   */
  getTrendPoints(
    symbol: string,
    exchangeId: number,
    marketType: MarketType,
    interval = DEFAULT_CHART_INTERVAL,
    limit = 24,
  ): Observable<ChartPoint[]> {
    return this.getOhlc(symbol, exchangeId, marketType, interval, limit).pipe(
      map((candles) =>
        candles
          .map((c) => ({
            time: openTimeMsToUtcTimestamp(c.open_time),
            value: c.close,
          }))
          .sort((a, b) => a.time - b.time),
      ),
    );
  }

  private flushOhlcCoalesce(key: string): void {
    const entry = this.ohlcCoalesce.get(key);
    if (!entry) return;
    this.ohlcCoalesce.delete(key);

    const { maxLimit, waiters } = entry;

    const cached = this.ohlcCache.get(key);
    if (cached && cached.limit >= maxLimit) {
      for (const waiter of waiters) {
        waiter.next(ChartService.sliceTail(cached.candles, waiter.limit));
        waiter.complete();
      }
      return;
    }
    const inflight = this.ohlcInflight.get(key);
    if (inflight && inflight.limit >= maxLimit) {
      inflight.shared$.subscribe({
        next: (candles) => {
          for (const waiter of waiters) {
            waiter.next(ChartService.sliceTail(candles, waiter.limit));
            waiter.complete();
          }
        },
      });
      return;
    }

    const fetchLimit = maxLimit;
    const shared$ = this.fetchOhlcHttp(
      entry.symbol,
      entry.exchangeId,
      entry.marketType,
      entry.interval,
      fetchLimit,
    ).pipe(
      tap((candles) => {
        // Do not persist empty/error fallbacks — that would block retries.
        if (candles.length === 0) return;
        const prev = this.ohlcCache.get(key);
        if (!prev || prev.limit <= fetchLimit) {
          this.ohlcCache.set(key, { limit: fetchLimit, candles });
        }
      }),
      finalize(() => {
        const cur = this.ohlcInflight.get(key);
        if (cur && cur.limit === fetchLimit) {
          this.ohlcInflight.delete(key);
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );

    this.ohlcInflight.set(key, { limit: fetchLimit, shared$ });
    shared$.subscribe({
      next: (candles) => {
        for (const waiter of waiters) {
          waiter.next(ChartService.sliceTail(candles, waiter.limit));
          waiter.complete();
        }
      },
    });
  }

  private fetchOhlcHttp(
    symbol: string,
    exchangeId: number,
    marketType: MarketType,
    interval: string,
    limit: number,
  ): Observable<OhlcCandle[]> {
    const url = `${API_PREFIX}/markets/${encodeURIComponent(symbol)}/ohlc`;
    return this.http
      .get<OhlcCandle[]>(url, {
        params: {
          exchange_id: exchangeId,
          interval,
          limit,
          market_type: marketType,
        },
      })
      .pipe(catchError(() => of([])));
  }

  private static ohlcCacheKey(
    symbol: string,
    exchangeId: number,
    marketType: MarketType,
    interval: string,
  ): string {
    return `${symbol}|${exchangeId}|${marketType}|${interval}`;
  }

  private static sliceTail(candles: OhlcCandle[], limit: number): OhlcCandle[] {
    if (candles.length <= limit) return candles;
    return candles.slice(-limit);
  }
}
