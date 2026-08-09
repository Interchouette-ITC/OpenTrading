// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { ExchangeEntry } from './exchange.service';
import { MarketType, marketTypeSupportsExchange } from './market-type.util';

/** Exchanges that list instruments for the given market type. */
export function exchangesForMarketType(
  exchanges: ExchangeEntry[],
  marketType: MarketType,
): ExchangeEntry[] {
  return exchanges.filter((exchange) =>
    marketTypeSupportsExchange(exchange.supported_market_types, marketType),
  );
}

/** Exchange labels for ids. */
export function exchangeLabelsForIds(
  exchanges: ExchangeEntry[],
  exchangeIds: ReadonlySet<number>,
): string[] {
  return [...exchangeIds]
    .map((id) => exchanges.find((entry) => entry.exchange_id === id)?.exchange)
    .filter((label): label is string => Boolean(label));
}

/** Picks spot when listed on the exchange, otherwise perpetual. */
export function primaryMarketTypeForExchange(
  exchanges: ExchangeEntry[],
  exchangeId: number,
): MarketType {
  const exchange = exchanges.find((entry) => entry.exchange_id === exchangeId);
  const supported = exchange?.supported_market_types ?? [];
  if (supported.includes(MarketType.Spot)) {
    return MarketType.Spot;
  }
  if (supported.includes(MarketType.Perpetual)) {
    return MarketType.Perpetual;
  }
  return MarketType.Spot;
}
