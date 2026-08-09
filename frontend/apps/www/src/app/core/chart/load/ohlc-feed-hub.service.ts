// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal } from '@angular/core';
import { Subscription, firstValueFrom, timer } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import {
  OHLC_STREAM_PATH,
  resolveStreamWebSocketUrl,
} from '../../constants/api.constants';
import { WATCHLIST_FORCE_REST_MODE } from '../../config/watchlist-mode.token';
import { ChartService, type OhlcCandle } from './chart.service';
import {
  alertOhlcFeedKey,
  normalizeAlertOhlcFeedParams,
  type AlertOhlcFeedParams,
} from '../../alerts/alert-ohlc-subscription.util';
import {
  ohlcPollIntervalMsForInterval,
  msUntilOhlcCloseFetch,
  expectedFormingOpenTimeMs,
  OHLC_CLOSE_RETRY_MS,
  OHLC_CLOSE_RETRY_BUDGET_MS,
} from '../../alerts/alert-ohlc-poll.util';
import { ohlcCandlesFingerprint } from '../price/price-candle-series.cache';
import { alertDiagnostics } from '../../alerts/alert-diagnostics';

const RECONNECT_DELAY_MS = 3_000;

export type OhlcCandlesListener = (candles: OhlcCandle[]) => void;

interface OhlcStreamPayload {
  symbol: string;
  exchange_id: number;
  interval: string;
  limit: number;
}

interface HubListener {
  id: number;
  limit: number;
  callback: OhlcCandlesListener;
}

interface HubBucket {
  params: AlertOhlcFeedParams;
  listeners: Map<number, HubListener>;
  maxLimit: number;
  ws: WebSocket | null;
  connectGeneration: number;
  reconnectTimer: ReturnType<typeof setTimeout> | null;
  closePollTimer: ReturnType<typeof setTimeout> | null;
  lastSnapshotFingerprint: string;
  lastFullSnapshot: OhlcCandle[];
  restSub: Subscription | null;
  connected: boolean;
}

/**
 * Multiplexed OHLC WebSocket (or REST) feeds keyed by symbol/exchange/interval/market.
 * Chart and alert evaluators share one connection per key; each listener receives its limit slice.
 */
@Injectable({
  providedIn: 'root',
})
export class OhlcFeedHubService {
  private readonly chartService = inject(ChartService);
  private readonly forceRestMode =
    inject(WATCHLIST_FORCE_REST_MODE, { optional: true }) ?? false;

  private readonly buckets = new Map<string, HubBucket>();
  private nextListenerId = 1;

  readonly anyConnected = signal(false);

  /**
   * Subscribes to OHLC snapshots for one feed key.
   * Returns unsubscribe; tears down the feed when the last listener leaves.
   */
  watch(
    partial: Pick<AlertOhlcFeedParams, 'symbol' | 'exchangeId' | 'interval'> & {
      marketType?: AlertOhlcFeedParams['marketType'];
      limit: number;
    },
    listener: OhlcCandlesListener,
  ): () => void {
    const params = normalizeAlertOhlcFeedParams(partial, partial.limit);
    if (!params.symbol || !params.interval || params.limit <= 0) {
      return () => undefined;
    }

    const key = alertOhlcFeedKey(params);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = this.createBucket(params);
      this.buckets.set(key, bucket);
      this.ensureConnected(bucket);
    }

    const listenerId = this.nextListenerId++;
    bucket.listeners.set(listenerId, {
      id: listenerId,
      limit: params.limit,
      callback: listener,
    });
    this.refreshMaxLimit(bucket);

    if (bucket.lastFullSnapshot.length > 0) {
      listener(sliceCandlesForLimit(bucket.lastFullSnapshot, params.limit));
    }

    alertDiagnostics.log('feed_watch', {
      feedKey: key,
      limit: params.limit,
      listenerId,
      listenerCount: bucket.listeners.size,
    });

    return () => {
      this.removeListener(key, listenerId);
    };
  }

  /** Returns whether the feed bucket for `params` has an active connection. */
  isConnected(params: AlertOhlcFeedParams): boolean {
    return this.buckets.get(alertOhlcFeedKey(params))?.connected ?? false;
  }

  private createBucket(params: AlertOhlcFeedParams): HubBucket {
    return {
      params,
      listeners: new Map(),
      maxLimit: params.limit,
      ws: null,
      connectGeneration: 0,
      reconnectTimer: null,
      closePollTimer: null,
      lastSnapshotFingerprint: '',
      lastFullSnapshot: [],
      restSub: null,
      connected: false,
    };
  }

  private removeListener(key: string, listenerId: number): void {
    const bucket = this.buckets.get(key);
    if (!bucket) return;
    bucket.listeners.delete(listenerId);
    alertDiagnostics.log('feed_unwatch', {
      feedKey: key,
      listenerId,
      listenerCount: bucket.listeners.size,
    });
    if (bucket.listeners.size === 0) {
      this.teardownBucket(key, bucket);
    } else {
      this.refreshMaxLimit(bucket);
    }
  }

  private refreshMaxLimit(bucket: HubBucket): void {
    let maxLimit = 0;
    for (const entry of bucket.listeners.values()) {
      maxLimit = Math.max(maxLimit, entry.limit);
    }
    if (maxLimit <= 0) return;
    if (maxLimit > bucket.maxLimit) {
      bucket.maxLimit = maxLimit;
      bucket.params = { ...bucket.params, limit: maxLimit };
      this.ensureConnected(bucket);
    }
  }

  private ensureConnected(bucket: HubBucket): void {
    bucket.connectGeneration += 1;
    bucket.lastSnapshotFingerprint = '';
    if (this.forceRestMode) {
      this.startRestPoll(bucket);
      return;
    }
    this.connectWebSocket(bucket);
  }

  private connectWebSocket(bucket: HubBucket): void {
    if (this.forceRestMode) return;

    const generation = bucket.connectGeneration;
    if (bucket.ws !== null) {
      const old = bucket.ws;
      bucket.ws = null;
      old.close();
    }

    const url = resolveStreamWebSocketUrl(OHLC_STREAM_PATH);
    const ws = new WebSocket(url);
    bucket.ws = ws;
    bucket.connected = false;
    this.syncAnyConnected();

    const payload: OhlcStreamPayload = {
      symbol: bucket.params.symbol,
      exchange_id: bucket.params.exchangeId,
      interval: bucket.params.interval,
      limit: bucket.maxLimit,
    };

    ws.onopen = () => {
      if (bucket.ws !== ws || generation !== bucket.connectGeneration) return;
      this.clearReconnect(bucket);
      bucket.connected = true;
      this.syncAnyConnected();
      alertDiagnostics.log('feed_ws_open', {
        feedKey: alertOhlcFeedKey(bucket.params),
        limit: bucket.maxLimit,
      });
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // onclose will reconnect.
      }
    };

    ws.onmessage = (event: MessageEvent) => {
      if (generation !== bucket.connectGeneration) return;
      try {
        const msg = JSON.parse(event.data as string) as {
          type?: string;
          candles?: OhlcCandle[];
        };
        if (msg.type === 'snapshot' && Array.isArray(msg.candles)) {
          this.ingestSnapshot(bucket, msg.candles, 'ws');
        }
      } catch {
        // Ignore malformed payloads.
      }
    };

    ws.onclose = () => {
      if (bucket.ws !== ws) return;
      bucket.ws = null;
      bucket.connected = false;
      this.syncAnyConnected();
      this.scheduleReconnect(bucket);
    };

    ws.onerror = () => {
      if (bucket.ws !== ws) return;
      bucket.ws = null;
      bucket.connected = false;
      this.syncAnyConnected();
      this.scheduleReconnect(bucket);
    };
  }

  private startRestPoll(bucket: HubBucket): void {
    bucket.restSub?.unsubscribe();
    this.clearClosePoll(bucket);
    bucket.connected = true;
    this.syncAnyConnected();
    const pollMs = ohlcPollIntervalMsForInterval(bucket.params.interval);
    bucket.restSub = timer(0, pollMs)
      .pipe(
        switchMap(() =>
          this.chartService.getOhlc(
            bucket.params.symbol,
            bucket.params.exchangeId,
            bucket.params.marketType,
            bucket.params.interval,
            bucket.maxLimit,
          ),
        ),
      )
      .subscribe((candles) => {
        this.ingestSnapshot(bucket, candles, 'rest');
      });
    this.scheduleRestClosePoll(bucket);
  }

  private scheduleRestClosePoll(bucket: HubBucket): void {
    this.clearClosePoll(bucket);
    const waitMs = msUntilOhlcCloseFetch(bucket.params.interval);
    bucket.closePollTimer = setTimeout(() => {
      void this.runRestCloseFetch(bucket).finally(() => {
        if (bucket.restSub != null) {
          this.scheduleRestClosePoll(bucket);
        }
      });
    }, waitMs);
  }

  private async runRestCloseFetch(bucket: HubBucket): Promise<void> {
    const expectedOpen = expectedFormingOpenTimeMs(bucket.params.interval);
    const deadline = Date.now() + OHLC_CLOSE_RETRY_BUDGET_MS;

    for (;;) {
      try {
        const candles = await firstValueFrom(
          this.chartService.getOhlc(
            bucket.params.symbol,
            bucket.params.exchangeId,
            bucket.params.marketType,
            bucket.params.interval,
            bucket.maxLimit,
          ),
        );
        this.ingestSnapshot(bucket, candles, 'rest');
        const formingOpen = candles[candles.length - 1]?.open_time;
        if (
          expectedOpen == null ||
          (typeof formingOpen === 'number' && formingOpen >= expectedOpen)
        ) {
          return;
        }
      } catch {
        // Retry until budget ends.
      }
      if (Date.now() >= deadline) {
        return;
      }
      await new Promise<void>((resolve) => {
        setTimeout(resolve, OHLC_CLOSE_RETRY_MS);
      });
    }
  }

  private clearClosePoll(bucket: HubBucket): void {
    if (bucket.closePollTimer != null) {
      clearTimeout(bucket.closePollTimer);
      bucket.closePollTimer = null;
    }
  }

  private ingestSnapshot(
    bucket: HubBucket,
    candles: OhlcCandle[],
    source: 'ws' | 'rest',
  ): void {
    const fingerprint = ohlcCandlesFingerprint(candles);
    if (
      fingerprint.length > 0 &&
      fingerprint === bucket.lastSnapshotFingerprint
    ) {
      alertDiagnostics.log('feed_snapshot_skipped', {
        feedKey: alertOhlcFeedKey(bucket.params),
        source,
        fingerprint,
      });
      return;
    }
    bucket.lastSnapshotFingerprint = fingerprint;
    bucket.lastFullSnapshot = candles;

    const forming = candles[candles.length - 1];
    alertDiagnostics.log('feed_snapshot', {
      feedKey: alertOhlcFeedKey(bucket.params),
      source,
      count: candles.length,
      formingOpenTime: forming?.open_time ?? null,
      fingerprint,
    });

    for (const entry of bucket.listeners.values()) {
      entry.callback(sliceCandlesForLimit(candles, entry.limit));
    }

    alertDiagnostics.updateFeedStatus({
      feedKey: alertOhlcFeedKey(bucket.params),
      connected: bucket.connected,
      formingOpenTime: forming?.open_time ?? null,
    });
  }

  private scheduleReconnect(bucket: HubBucket): void {
    this.clearReconnect(bucket);
    bucket.reconnectTimer = setTimeout(() => {
      this.connectWebSocket(bucket);
    }, RECONNECT_DELAY_MS);
  }

  private clearReconnect(bucket: HubBucket): void {
    if (bucket.reconnectTimer != null) {
      clearTimeout(bucket.reconnectTimer);
      bucket.reconnectTimer = null;
    }
  }

  private teardownBucket(key: string, bucket: HubBucket): void {
    this.clearReconnect(bucket);
    this.clearClosePoll(bucket);
    if (bucket.ws) {
      bucket.ws.close();
      bucket.ws = null;
    }
    bucket.restSub?.unsubscribe();
    bucket.restSub = null;
    bucket.connected = false;
    this.buckets.delete(key);
    this.syncAnyConnected();
    alertDiagnostics.log('feed_teardown', { feedKey: key });
  }

  private syncAnyConnected(): void {
    let connected = false;
    for (const bucket of this.buckets.values()) {
      if (bucket.connected) {
        connected = true;
        break;
      }
    }
    this.anyConnected.set(connected);
  }
}

function sliceCandlesForLimit(
  candles: OhlcCandle[],
  limit: number,
): OhlcCandle[] {
  if (candles.length <= limit) {
    return candles;
  }
  return candles.slice(candles.length - limit);
}
