// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { ALERT_OHLC_LIMIT } from '../constants/alert.constants';
import {
  alertOhlcFeedKey,
  normalizeAlertOhlcFeedParams,
  type AlertOhlcFeedParams,
} from './alert-ohlc-subscription.util';
import {
  OhlcFeedHubService,
  type OhlcCandlesListener,
} from '../chart/load/ohlc-feed-hub.service';

export type { OhlcCandlesListener };

/**
 * Alert OHLC feeds via the shared {@link OhlcFeedHubService} (same stream as the chart when keys match).
 */
@Injectable({
  providedIn: 'root',
})
export class AlertOhlcFeedService {
  private readonly feedHub = inject(OhlcFeedHubService);

  /**
   * Subscribes to OHLC snapshots for alert evaluation.
   * Returns an unsubscribe function; feed is torn down when last listener leaves.
   */
  watch(
    partial: Pick<AlertOhlcFeedParams, 'symbol' | 'exchangeId' | 'interval'> & {
      marketType?: AlertOhlcFeedParams['marketType'];
      limit?: number;
    },
    listener: OhlcCandlesListener,
  ): () => void {
    const params = normalizeAlertOhlcFeedParams(partial, ALERT_OHLC_LIMIT);
    if (!params.symbol || !params.interval) {
      return () => undefined;
    }

    return this.feedHub.watch(
      {
        symbol: params.symbol,
        exchangeId: params.exchangeId,
        interval: params.interval,
        marketType: params.marketType,
        limit: params.limit,
      },
      listener,
    );
  }

  /** Stable feed key for the given OHLC subscription params. */
  feedKey(params: AlertOhlcFeedParams): string {
    return alertOhlcFeedKey(params);
  }
}
