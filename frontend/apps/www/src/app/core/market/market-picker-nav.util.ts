// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { isGroupedResult } from './market-picker-group.util';
import type {
  EnrichedMarketSearchHit,
  MarketSearchResultGroup,
} from '../types/market-search.types';

export type MarketPickerNavEntry =
  | { kind: 'group'; key: string; group: MarketSearchResultGroup }
  | { kind: 'row'; item: EnrichedMarketSearchHit; groupKey?: string };

/** Builds market picker nav entries. */
export function buildMarketPickerNavEntries(
  groups: MarketSearchResultGroup[],
  expanded: ReadonlySet<string>,
  flatList: boolean,
  hits: EnrichedMarketSearchHit[],
): MarketPickerNavEntry[] {
  if (flatList) {
    return hits.map((item) => ({ kind: 'row', item }));
  }

  const entries: MarketPickerNavEntry[] = [];
  for (const group of groups) {
    if (isGroupedResult(group)) {
      entries.push({ kind: 'group', key: group.key, group });
      if (expanded.has(group.key)) {
        for (const item of group.items) {
          entries.push({ kind: 'row', item, groupKey: group.key });
        }
      }
    } else if (group.items[0]) {
      entries.push({ kind: 'row', item: group.items[0] });
    }
  }
  return entries;
}

/** Nav entry key. */
export function navEntryKey(entry: MarketPickerNavEntry): string {
  if (entry.kind === 'group') {
    return `group:${entry.key}`;
  }
  return `row:${entry.item.symbol}:${entry.item.exchange_id}`;
}
