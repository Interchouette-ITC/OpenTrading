// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { symbolToBase, symbolToQuote } from './asset-name.util';
import type {
  EnrichedMarketSearchHit,
  MarketSearchHit,
} from '../types/market-search.types';

/** Enrich market search hit. */
export function enrichMarketSearchHit(
  hit: MarketSearchHit,
): EnrichedMarketSearchHit {
  return {
    ...hit,
    base: hit.base?.trim() || symbolToBase(hit.symbol),
    quote: hit.quote?.trim() || symbolToQuote(hit.symbol),
    base_name: hit.base_name ?? null,
    base_image_url: hit.base_image_url ?? null,
  };
}

/** Client-side filter for multi-exchange chip selection (API accepts one exchange_id). */
export function filterMarketSearchHits(
  hits: EnrichedMarketSearchHit[],
  filters: {
    quote: string | null;
    exchangeIds: ReadonlySet<number>;
  },
): EnrichedMarketSearchHit[] {
  return hits.filter((hit) => {
    if (filters.quote && hit.quote !== filters.quote) {
      return false;
    }
    if (
      filters.exchangeIds.size > 0 &&
      !filters.exchangeIds.has(hit.exchange_id)
    ) {
      return false;
    }
    return true;
  });
}

/** Single exchange id for api. */
export function singleExchangeIdForApi(
  exchangeIds: ReadonlySet<number>,
): number | null {
  return exchangeIds.size === 1 ? [...exchangeIds][0] : null;
}
