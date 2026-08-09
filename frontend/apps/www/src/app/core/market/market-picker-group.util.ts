// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type {
  EnrichedMarketSearchHit,
  MarketSearchResultGroup,
} from '../types/market-search.types';

/** Groups hits by base+quote when two or more venues share the pair. */
export function groupMarketSearchHits(
  hits: EnrichedMarketSearchHit[],
): MarketSearchResultGroup[] {
  const byKey = new Map<string, EnrichedMarketSearchHit[]>();
  for (const hit of hits) {
    const key = `${hit.base}:${hit.quote || hit.symbol}`;
    const bucket = byKey.get(key);
    if (bucket) {
      bucket.push(hit);
    } else {
      byKey.set(key, [hit]);
    }
  }

  const groups: MarketSearchResultGroup[] = [];
  for (const [key, items] of byKey) {
    const [base, quote] = key.split(':');
    groups.push({
      key,
      base: base ?? items[0]?.base ?? '',
      quote: quote ?? items[0]?.quote ?? '',
      items,
    });
  }

  groups.sort((a, b) => {
    const baseCmp = a.base.localeCompare(b.base);
    if (baseCmp !== 0) return baseCmp;
    return a.quote.localeCompare(b.quote);
  });

  return groups;
}

/** Whether is grouped result. */
export function isGroupedResult(group: MarketSearchResultGroup): boolean {
  return group.items.length > 1;
}
