// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import type { OhlcCandle } from './chart.service';
import {
  DEFAULT_MARKET_TYPE,
  type MarketType,
} from '../../market/market-type.util';
import { OhlcFeedHubService } from './ohlc-feed-hub.service';

/**
 * Chart-facing OHLC stream; delegates to {@link OhlcFeedHubService} so alerts share the same feed.
 */
@Injectable({
  providedIn: 'root',
})
export class ChartStreamService {
  private readonly feedHub = inject(OhlcFeedHubService);

  private releaseHubWatch: (() => void) | null = null;
  private readonly candlesSubject = new BehaviorSubject<OhlcCandle[]>([]);

  readonly connected = signal(false);
  readonly candles$: Observable<OhlcCandle[]> =
    this.candlesSubject.asObservable();

  /**
   * Subscribe to OHLC stream for a given symbol, exchange and interval.
   * Replaces any previous chart subscription.
   */
  subscribe(
    symbol: string,
    exchangeId: number,
    interval: string,
    limit: number,
    marketType: MarketType = DEFAULT_MARKET_TYPE,
  ): void {
    this.releaseHubWatch?.();
    this.releaseHubWatch = null;
    this.candlesSubject.next([]);

    this.releaseHubWatch = this.feedHub.watch(
      { symbol, exchangeId, interval, marketType, limit },
      (candles) => {
        this.connected.set(this.feedHub.anyConnected());
        this.candlesSubject.next(candles);
      },
    );
    this.connected.set(this.feedHub.anyConnected());
  }

  /** Disconnects from the stream and clears chart candles. */
  disconnect(): void {
    this.releaseHubWatch?.();
    this.releaseHubWatch = null;
    this.connected.set(false);
    this.candlesSubject.next([]);
  }
}
