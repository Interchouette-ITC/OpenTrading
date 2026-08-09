// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OrderBookLevel } from '../types/order-book.types';

/** Max quantity on one side for depth bar scaling. */
export function maxQuantityPerSide(levels: OrderBookLevel[]): number {
  let max = 0;
  for (const level of levels) {
    if (level.quantity > max) {
      max = level.quantity;
    }
  }
  return max;
}

/** Sum of quantities on one side. */
export function sumQuantity(levels: OrderBookLevel[]): number {
  let sum = 0;
  for (const level of levels) {
    if (Number.isFinite(level.quantity)) {
      sum += level.quantity;
    }
  }
  return sum;
}

export interface BidAskImbalance {
  bidPercent: number;
  askPercent: number;
}

/** Bid/ask volume share across visible levels (0–100 each). */
export function bidAskImbalance(
  bids: OrderBookLevel[],
  asks: OrderBookLevel[],
): BidAskImbalance | null {
  const bidQty = sumQuantity(bids);
  const askQty = sumQuantity(asks);
  const total = bidQty + askQty;
  if (total <= 0 || !Number.isFinite(total)) {
    return null;
  }
  const bidPercent = (bidQty / total) * 100;
  return {
    bidPercent,
    askPercent: 100 - bidPercent,
  };
}

export interface OrderBookWall {
  side: 'bid' | 'ask';
  price: number;
  quantity: number;
}

/** Largest resting size on one side. */
export function largestWallOnSide(
  side: 'bid' | 'ask',
  levels: OrderBookLevel[],
): OrderBookWall | null {
  let best: OrderBookWall | null = null;
  for (const level of levels) {
    if (
      !best ||
      level.quantity > best.quantity ||
      (level.quantity === best.quantity &&
        (side === 'bid' ? level.price > best.price : level.price < best.price))
    ) {
      best = { side, price: level.price, quantity: level.quantity };
    }
  }
  return best;
}

/** Mid price from best bid and ask. */
export function midPrice(
  bestBid: number | null | undefined,
  bestAsk: number | null | undefined,
): number | null {
  if (
    bestBid == null ||
    bestAsk == null ||
    !Number.isFinite(bestBid) ||
    !Number.isFinite(bestAsk)
  ) {
    return null;
  }
  return (bestBid + bestAsk) / 2;
}

export type OrderBookTickGroup =
  | 'auto'
  | '0.0001'
  | '0.01'
  | '0.1'
  | '1'
  | '10'
  | '100'
  | '1000';

const TICK_GROUP_VALUES: Record<Exclude<OrderBookTickGroup, 'auto'>, number> = {
  '0.0001': 0.0001,
  '0.01': 0.01,
  '0.1': 0.1,
  '1': 1,
  '10': 10,
  '100': 100,
  '1000': 1000,
};

/** Resolves tick bucket size from mid price when mode is auto. */
export function autoTickSize(mid: number | null): number {
  if (mid == null || !Number.isFinite(mid) || mid <= 0) return 0.01;
  if (mid >= 10_000) return 10;
  if (mid >= 1_000) return 1;
  if (mid >= 100) return 0.1;
  if (mid >= 1) return 0.01;
  return 0.0001;
}

/** Resolves tick size. */
export function resolveTickSize(
  group: OrderBookTickGroup,
  mid: number | null,
): number {
  if (group === 'auto') return autoTickSize(mid);
  return TICK_GROUP_VALUES[group];
}

/** Aggregates levels into price buckets. */
export function groupLevels(
  levels: OrderBookLevel[],
  tickSize: number,
  side: 'bid' | 'ask',
): OrderBookLevel[] {
  if (tickSize <= 0 || !Number.isFinite(tickSize)) return levels;
  const buckets = new Map<number, number>();
  for (const level of levels) {
    const bucket =
      side === 'bid'
        ? Math.floor(level.price / tickSize) * tickSize
        : Math.ceil(level.price / tickSize) * tickSize;
    const rounded = Number(bucket.toFixed(12));
    buckets.set(rounded, (buckets.get(rounded) ?? 0) + level.quantity);
  }
  const entries = [...buckets.entries()].map(([price, quantity]) => ({
    price,
    quantity,
  }));
  if (side === 'bid') {
    entries.sort((a, b) => b.price - a.price);
  } else {
    entries.sort((a, b) => a.price - b.price);
  }
  return entries;
}

/** Level key. */
export function levelKey(side: 'bid' | 'ask', price: number): string {
  return `${side}:${price}`;
}

/** Keys for levels whose quantity changed between snapshots. */
export function changedLevelKeys(
  previous: OrderBookSnapshotLike | null,
  next: OrderBookSnapshotLike | null,
): Set<string> {
  const changed = new Set<string>();
  if (!previous || !next) return changed;
  compareSide(previous.bids, next.bids, 'bid', changed);
  compareSide(previous.asks, next.asks, 'ask', changed);
  return changed;
}

interface OrderBookSnapshotLike {
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
}

function compareSide(
  prev: OrderBookLevel[],
  next: OrderBookLevel[],
  side: 'bid' | 'ask',
  changed: Set<string>,
): void {
  const prevMap = new Map(prev.map((level) => [level.price, level.quantity]));
  for (const level of next) {
    const before = prevMap.get(level.price);
    if (before === undefined || before !== level.quantity) {
      changed.add(levelKey(side, level.price));
    }
  }
}
