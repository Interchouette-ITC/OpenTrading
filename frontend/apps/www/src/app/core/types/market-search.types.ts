// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** One symbol search hit from the markets API. */
export interface MarketSearchHit {
  symbol: string;
  exchange_id: number;
  exchange: string;
  market_type?: string;
  base?: string;
  quote?: string;
  base_name?: string | null;
  base_image_url?: string | null;
}

/** Client-normalized search hit with parsed base and quote. */
export interface EnrichedMarketSearchHit extends MarketSearchHit {
  base: string;
  quote: string;
  base_name?: string | null;
  base_image_url?: string | null;
}

/** Collapsible group of hits sharing the same base and quote. */
export interface MarketSearchResultGroup {
  key: string;
  base: string;
  quote: string;
  items: EnrichedMarketSearchHit[];
}
