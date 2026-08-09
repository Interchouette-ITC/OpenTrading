// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Raw item from backend (WS or HTTP). price_at_utc_midnight = fixed UTC midnight; rolling_24h_open = price 24h ago. */
export interface RawPriceItem {
  symbol: string;
  exchange_id: number;
  last_price: number;
  /** Exchange-provided price string for display (e.g. "86.56", "0.01000"). */
  last_price_display?: string;
  /** Price at UTC midnight (fixed daily reference). Not rolling 24h ago. */
  price_at_utc_midnight?: number;
  /** Rolling 24h open (price 24h ago). From extended.rolling_24h_open when present. */
  rolling_24h_open?: number;
  volume: number;
}

/** Result from worker (price + midnight change + rolling change). */
export interface ComputedPriceItem {
  symbol: string;
  exchange_id: number;
  price: number;
  changeMidnight: number;
  changePercentMidnight: number;
  changeRolling24h: number;
  changePercentRolling24h: number;
}
