// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { Subject, Observable } from 'rxjs';
import {
  resolveStreamWebSocketUrl,
  WATCHLIST_STREAM_PATH,
} from '../constants/api.constants';
import { PriceWorkerService } from '../workers/price-worker.service';
import type {
  ComputedPriceItem,
  RawPriceItem,
} from '../workers/price-worker.types';

/** Computed item with change fields optional when reference data was missing. */
export interface StreamComputedItem extends Omit<
  ComputedPriceItem,
  | 'changeMidnight'
  | 'changePercentMidnight'
  | 'changeRolling24h'
  | 'changePercentRolling24h'
> {
  /** Exchange-provided price string when API sends it. */
  priceDisplay?: string;
  changeMidnight?: number;
  changePercentMidnight?: number;
  changeRolling24h?: number;
  changePercentRolling24h?: number;
  /** Bid price (order book). */
  bidPrice?: number;
  /** Ask price (order book). */
  askPrice?: number;
}

export interface WatchlistStreamItem {
  symbol: string;
  exchange_id: number;
  market_type?: string;
}

/** Backend sends bid_price/ask_price at top level (from WS); extended has rolling_24h_open only. */
interface PricesMessagePayload {
  type: 'prices';
  items: Array<
    Omit<RawPriceItem, 'rolling_24h_open'> & {
      last_price_display?: string | null;
      bid_price?: number | null;
      ask_price?: number | null;
      extended?: {
        rolling_24h_open?: number | null;
      } | null;
    }
  >;
}

/** If no message received for this long, treat connection as dead (server may have died without close). */
const STALE_CONNECTION_MS = 25_000;

/** Subscribes to watchlist price stream updates. */
@Injectable({
  providedIn: 'root',
})
export class WatchlistStreamService {
  private readonly document = inject(DOCUMENT);
  private readonly priceWorker = inject(PriceWorkerService);

  private ws: WebSocket | null = null;
  private pendingWatchlist: WatchlistStreamItem[] | null = null;
  private readonly resultsSubject = new Subject<StreamComputedItem[]>();
  private staleCheckTimer: ReturnType<typeof setTimeout> | null = null;

  readonly connected = signal(false);
  readonly results$: Observable<StreamComputedItem[]> =
    this.resultsSubject.asObservable();

  private clearStaleCheck(): void {
    if (this.staleCheckTimer != null) {
      clearTimeout(this.staleCheckTimer);
      this.staleCheckTimer = null;
    }
  }

  private markDisconnected(): void {
    this.clearStaleCheck();
    this.connected.set(false);
    this.ws = null;
  }

  private resetStaleCheck(): void {
    this.clearStaleCheck();
    this.staleCheckTimer = setTimeout(() => {
      this.staleCheckTimer = null;
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.ws.close();
      }
      this.markDisconnected();
    }, STALE_CONNECTION_MS);
  }

  /**
   * Connect to the watchlist price stream. Call sendWatchlist after connect to subscribe.
   */
  connect(streamPath: string = WATCHLIST_STREAM_PATH): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;
    if (this.ws?.readyState === WebSocket.CONNECTING) return;

    this.clearStaleCheck();
    const url = resolveStreamWebSocketUrl(streamPath);
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      this.connected.set(true);
      this.resetStaleCheck();
      if (this.pendingWatchlist && this.pendingWatchlist.length > 0) {
        this.sendWatchlist(this.pendingWatchlist);
      }
    };

    this.ws.onmessage = (event: MessageEvent) => {
      this.resetStaleCheck();
      try {
        const msg = JSON.parse(event.data as string) as PricesMessagePayload;
        if (msg.type === 'prices' && Array.isArray(msg.items)) {
          const rawItems: RawPriceItem[] = msg.items.map((e) => ({
            symbol: e.symbol,
            exchange_id: e.exchange_id,
            last_price: e.last_price,
            last_price_display: e.last_price_display,
            price_at_utc_midnight: e.price_at_utc_midnight,
            volume: e.volume,
            rolling_24h_open:
              e.extended?.rolling_24h_open != null &&
              e.extended.rolling_24h_open !== 0
                ? e.extended.rolling_24h_open
                : undefined,
          }));
          this.priceWorker
            .compute24hFromRaw(rawItems)
            .then((items) => {
              const withOptional: StreamComputedItem[] = items.map(
                (computed, i) => {
                  const raw = rawItems[i];
                  const orig = msg.items[i];
                  const hasMidnight =
                    raw.last_price > 0 &&
                    raw.price_at_utc_midnight != null &&
                    raw.price_at_utc_midnight !== 0;
                  const hasRolling =
                    raw.last_price > 0 &&
                    raw.rolling_24h_open != null &&
                    raw.rolling_24h_open !== 0;
                  const bid = orig?.bid_price;
                  const ask = orig?.ask_price;
                  return {
                    ...computed,
                    priceDisplay: raw?.last_price_display,
                    changeMidnight: hasMidnight
                      ? computed.changeMidnight
                      : undefined,
                    changePercentMidnight: hasMidnight
                      ? computed.changePercentMidnight
                      : undefined,
                    changeRolling24h: hasRolling
                      ? computed.changeRolling24h
                      : undefined,
                    changePercentRolling24h: hasRolling
                      ? computed.changePercentRolling24h
                      : undefined,
                    bidPrice:
                      bid != null && Number.isFinite(bid) ? bid : undefined,
                    askPrice:
                      ask != null && Number.isFinite(ask) ? ask : undefined,
                  };
                },
              );
              this.resultsSubject.next(withOptional);
            })
            .catch((err) => this.resultsSubject.error(err));
        }
      } catch {
        // ignore non-JSON or unexpected messages
      }
    };

    this.ws.onclose = () => {
      this.markDisconnected();
    };

    this.ws.onerror = () => {
      this.markDisconnected();
    };
  }

  /**
   * Send watchlist to the backend. Call on connect and whenever the active watchlist changes.
   */
  sendWatchlist(items: WatchlistStreamItem[]): void {
    this.pendingWatchlist = items;
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(items));
    }
  }

  /**
   * Disconnect from the stream.
   */
  disconnect(): void {
    this.clearStaleCheck();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connected.set(false);
    this.pendingWatchlist = null;
  }
}
