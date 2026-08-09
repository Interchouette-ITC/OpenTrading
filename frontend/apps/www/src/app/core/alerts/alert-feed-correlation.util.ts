// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { parseOhlcLoadKey } from '../chart/load/center-ohlc-load.service';
import { alertOhlcFeedKey } from './alert-ohlc-subscription.util';

/** Maps center chart load key to alert OHLC feed key (without limit). */
export function alertFeedKeyFromChartLoadKey(loadKey: string): string | null {
  if (!loadKey) return null;
  try {
    const params = parseOhlcLoadKey(loadKey);
    return alertOhlcFeedKey({
      symbol: params.symbol,
      exchangeId: params.exchangeId,
      interval: params.interval,
      marketType: params.marketType,
      limit: 1,
    });
  } catch {
    return null;
  }
}
