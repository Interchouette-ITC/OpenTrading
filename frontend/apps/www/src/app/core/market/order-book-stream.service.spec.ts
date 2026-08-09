// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { orderBookMatchesSubscription } from './order-book-stream.service';
import type { OrderBookSnapshot } from '../types/order-book.types';
import { MarketType } from './market-type.util';

function book(overrides: Partial<OrderBookSnapshot> = {}): OrderBookSnapshot {
  return {
    symbol: 'BTCUSDT',
    exchange_id: 1,
    market_type: 'spot',
    bids: [{ price: 100, quantity: 1 }],
    asks: [{ price: 101, quantity: 1 }],
    best_bid: 100,
    best_ask: 101,
    updated_at_ms: 1,
    source: 'live',
    ...overrides,
  };
}

describe('order book stream health', () => {
  it('accepts snapshots that match the active subscription', () => {
    expect(
      orderBookMatchesSubscription(book(), {
        symbol: 'BTCUSDT',
        exchange_id: 1,
        market_type: MarketType.Spot,
      }),
    ).toBe(true);
  });

  it('rejects stale snapshots from a previous instrument', () => {
    expect(
      orderBookMatchesSubscription(book({ symbol: 'ETHUSDT' }), {
        symbol: 'BTCUSDT',
        exchange_id: 1,
        market_type: MarketType.Spot,
      }),
    ).toBe(false);
    expect(
      orderBookMatchesSubscription(book({ exchange_id: 2 }), {
        symbol: 'BTCUSDT',
        exchange_id: 1,
        market_type: MarketType.Spot,
      }),
    ).toBe(false);
  });

  it('normalizes market_type so spot aliases still match', () => {
    expect(
      orderBookMatchesSubscription(book({ market_type: 'SPOT' }), {
        symbol: 'btcusdt',
        exchange_id: 1,
        market_type: MarketType.Spot,
      }),
    ).toBe(true);
  });
});
