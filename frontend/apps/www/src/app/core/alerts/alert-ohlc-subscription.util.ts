// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  DEFAULT_MARKET_TYPE,
  normalizeMarketType,
  type MarketType,
} from '../market/market-type.util';

/** Parameters for one OHLC feed used by alert evaluators. */
export interface AlertOhlcFeedParams {
  symbol: string;
  exchangeId: number;
  interval: string;
  marketType: MarketType;
  limit: number;
}

/** Alert ohlc feed key. */
export function alertOhlcFeedKey(params: AlertOhlcFeedParams): string {
  return `${params.symbol}|${params.exchangeId}|${params.interval}|${params.marketType}`;
}

/** Normalize alert ohlc feed params. */
export function normalizeAlertOhlcFeedParams(
  partial: Pick<AlertOhlcFeedParams, 'symbol' | 'exchangeId' | 'interval'> & {
    marketType?: MarketType | string | null;
    limit?: number;
  },
  defaultLimit: number,
): AlertOhlcFeedParams {
  return {
    symbol: partial.symbol.trim(),
    exchangeId: partial.exchangeId,
    interval: partial.interval.trim(),
    marketType: normalizeMarketType(partial.marketType ?? DEFAULT_MARKET_TYPE),
    limit: partial.limit ?? defaultLimit,
  };
}
