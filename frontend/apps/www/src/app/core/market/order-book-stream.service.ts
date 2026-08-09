// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';
import { Subject, Observable } from 'rxjs';
import {
  ORDERBOOK_STREAM_PATH,
  resolveStreamWebSocketUrl,
  STREAM_RECONNECT_INTERVAL_MS,
} from '../constants/api.constants';
import type { OrderBookSnapshot } from '../types/order-book.types';
import type { MarketType } from './market-type.util';
import { normalizeMarketType } from './market-type.util';

export interface OrderBookStreamSubscription {
  symbol: string;
  exchange_id: number;
  market_type: MarketType;
  depth?: number;
}

interface OrderBookMessagePayload {
  type: 'orderbook' | 'error';
  book?: OrderBookSnapshot;
  error?: string;
}

/** Retry open while an active stream subscription remains. */

/** Subscribes to order-book stream updates for a symbol. */
@Injectable({
  providedIn: 'root',
})
export class OrderBookStreamService {
  private ws: WebSocket | null = null;
  private pendingSubscription: OrderBookStreamSubscription | null = null;
  private activeSubscription: OrderBookStreamSubscription | null = null;
  /** Invalidates handlers from sockets that were replaced or closed. */
  private connectionGen = 0;
  private readonly snapshotSubject = new Subject<OrderBookSnapshot>();
  private reconnectInterval: ReturnType<typeof setInterval> | null = null;

  readonly connected = signal(false);
  readonly streamError = signal<string | null>(null);
  readonly snapshot$: Observable<OrderBookSnapshot> =
    this.snapshotSubject.asObservable();

  private markDisconnected(): void {
    this.connected.set(false);
    this.ws = null;
  }

  private startReconnectLoop(): void {
    if (this.reconnectInterval != null) return;
    this.reconnectInterval = setInterval(() => {
      if (!this.pendingSubscription) {
        this.stopReconnectLoop();
        return;
      }
      if (this.ws?.readyState === WebSocket.OPEN) return;
      if (this.ws?.readyState === WebSocket.CONNECTING) return;
      this.connect();
    }, STREAM_RECONNECT_INTERVAL_MS);
  }

  private stopReconnectLoop(): void {
    if (this.reconnectInterval == null) return;
    clearInterval(this.reconnectInterval);
    this.reconnectInterval = null;
  }

  private subscriptionKey(sub: OrderBookStreamSubscription): string {
    return `${sub.exchange_id}:${sub.market_type}:${sub.symbol.trim().toLowerCase()}`;
  }

  private subscriptionsEqual(
    a: OrderBookStreamSubscription | null,
    b: OrderBookStreamSubscription | null,
  ): boolean {
    if (!a || !b) return false;
    return this.subscriptionKey(a) === this.subscriptionKey(b);
  }

  private teardownSocket(): void {
    const ws = this.ws;
    this.ws = null;
    this.connected.set(false);
    if (!ws) return;
    ws.onopen = null;
    ws.onmessage = null;
    ws.onclose = null;
    ws.onerror = null;
    ws.close();
  }

  /** Connect. */
  connect(streamPath: string = ORDERBOOK_STREAM_PATH): void {
    if (this.ws?.readyState === WebSocket.OPEN) return;
    if (this.ws?.readyState === WebSocket.CONNECTING) return;

    this.teardownSocket();
    const gen = ++this.connectionGen;
    const url = resolveStreamWebSocketUrl(streamPath);
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      if (gen !== this.connectionGen || this.ws !== ws) return;
      this.connected.set(true);
      if (this.pendingSubscription) {
        this.sendSubscription(this.pendingSubscription);
      }
    };

    ws.onmessage = (event: MessageEvent) => {
      if (gen !== this.connectionGen || this.ws !== ws) return;
      try {
        const msg = JSON.parse(event.data as string) as OrderBookMessagePayload;
        if (msg.type === 'error' && msg.error) {
          this.streamError.set(msg.error);
          return;
        }
        if (msg.type === 'orderbook' && msg.book) {
          this.streamError.set(null);
          this.snapshotSubject.next(msg.book);
        }
      } catch {
        // ignore non-JSON or unexpected messages
      }
    };

    ws.onclose = () => {
      if (gen !== this.connectionGen || this.ws !== ws) return;
      this.markDisconnected();
    };

    ws.onerror = () => {
      if (gen !== this.connectionGen || this.ws !== ws) return;
      this.markDisconnected();
    };
  }

  /** Subscribe. */
  subscribe(subscription: OrderBookStreamSubscription): void {
    const instrumentChanged = !this.subscriptionsEqual(
      this.activeSubscription,
      subscription,
    );
    this.pendingSubscription = subscription;
    this.startReconnectLoop();
    if (this.ws?.readyState === WebSocket.OPEN) {
      if (instrumentChanged) {
        this.reconnect();
      } else {
        this.sendSubscription(subscription);
      }
      return;
    }

    if (this.ws?.readyState === WebSocket.CONNECTING) {
      if (instrumentChanged) {
        this.reconnect();
      }
      return;
    }

    this.connect();
  }

  /** Reconnect. */
  reconnect(): void {
    this.streamError.set(null);
    this.teardownSocket();
    this.connect();
  }

  /** Disconnect. */
  disconnect(): void {
    this.connectionGen++;
    this.stopReconnectLoop();
    this.teardownSocket();
    this.pendingSubscription = null;
    this.activeSubscription = null;
    this.streamError.set(null);
  }

  private sendSubscription(subscription: OrderBookStreamSubscription): void {
    if (this.ws?.readyState !== WebSocket.OPEN) return;
    this.activeSubscription = subscription;
    this.ws.send(JSON.stringify(subscription));
  }
}

/** Order book matches subscription. */
export function orderBookMatchesSubscription(
  book: OrderBookSnapshot,
  subscription: OrderBookStreamSubscription,
): boolean {
  return (
    book.symbol.trim().toLowerCase() ===
      subscription.symbol.trim().toLowerCase() &&
    book.exchange_id === subscription.exchange_id &&
    normalizeMarketType(book.market_type) === subscription.market_type
  );
}
