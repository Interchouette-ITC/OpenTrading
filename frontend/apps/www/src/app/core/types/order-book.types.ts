// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** One price level in an order book snapshot. */
export interface OrderBookLevel {
  price: number;
  quantity: number;
}

/** Order book snapshot from the markets API. */
export interface OrderBookSnapshot {
  symbol: string;
  exchange_id: number;
  market_type: string;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  updated_at_ms?: number | null;
  best_bid?: number | null;
  best_ask?: number | null;
  source?: 'live' | string;
}
