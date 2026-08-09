// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/// <reference lib="webworker" />

/**
 * Price worker: loads WASM once, then computes 24h change from raw items.
 * Uses promise-worker protocol: one message in, one value (or promise) out.
 */

import registerPromiseWorker from 'promise-worker/register';
import type { ComputedPriceItem, RawPriceItem } from './price-worker.types';

type InitMessage = { type: 'init'; wasmUrl: string };
type ComputeMessage = { type: 'compute'; items: RawPriceItem[] };
type InMessage = InitMessage | ComputeMessage;

type Compute24hChangeFn = (
  lastPrice: number,
  price24hAgo: number,
) => Float64Array;

let compute24hChange: Compute24hChangeFn | null = null;

registerPromiseWorker(async (message: InMessage): Promise<unknown> => {
  if (!message || typeof (message as { type?: string }).type !== 'string') {
    return { error: 'invalid message' };
  }

  if (message.type === 'init') {
    const wasmUrl = (message as InitMessage).wasmUrl;
    try {
      const wasm = await import('open-trading-wasm');
      await wasm.default({ module_or_path: wasmUrl });
      compute24hChange = wasm.compute_24h_change;
      return { ready: true };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  if (message.type === 'compute') {
    const rawItems = (message as ComputeMessage).items;
    if (!Array.isArray(rawItems)) {
      return { error: 'invalid items' };
    }
    if (!compute24hChange) {
      return { error: 'WASM not initialized' };
    }
    const fn = compute24hChange;
    const items: ComputedPriceItem[] = rawItems.map((item) => {
      const effectiveMidnight =
        item.price_at_utc_midnight != null && item.price_at_utc_midnight !== 0
          ? item.price_at_utc_midnight
          : item.last_price;
      const outMidnight = fn(item.last_price, effectiveMidnight);
      const changeMidnight = outMidnight[0] ?? 0;
      const changePercentMidnight = outMidnight[1] ?? 0;

      const effectiveRolling =
        item.rolling_24h_open != null && item.rolling_24h_open !== 0
          ? item.rolling_24h_open
          : item.last_price;
      const outRolling = fn(item.last_price, effectiveRolling);
      const changeRolling24h = outRolling[0] ?? 0;
      const changePercentRolling24h = outRolling[1] ?? 0;

      return {
        symbol: item.symbol,
        exchange_id: item.exchange_id,
        price: item.last_price,
        changeMidnight,
        changePercentMidnight,
        changeRolling24h,
        changePercentRolling24h,
      };
    });
    return { items };
  }

  return { error: 'unknown message type' };
});
