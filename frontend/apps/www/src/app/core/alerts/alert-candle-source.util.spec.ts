// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { OhlcCandle } from '../chart/load/chart.service';
import { PriceCandleMode } from '../types/center-chart.types';
import {
  detectAlertSnapshotChange,
  parseAlertCandleSource,
} from './alert-candle-source.util';

function ohlc(openTime: number, open: number, close: number): OhlcCandle {
  return {
    open_time: openTime,
    open,
    high: Math.max(open, close),
    low: Math.min(open, close),
    close,
    volume: 1,
  };
}

describe('alert-candle-source.util', () => {
  it('parses valid candle source only', () => {
    expect(parseAlertCandleSource(PriceCandleMode.Candles)).toBe(
      PriceCandleMode.Candles,
    );
    expect(parseAlertCandleSource(undefined)).toBeNull();
    expect(parseAlertCandleSource('invalid')).toBeNull();
  });

  it('uses regular OHLC direction for candle source candles', () => {
    const prev = [ohlc(1, 10, 10.5), ohlc(2, 10.4, 10.6)];
    const next = [...prev, ohlc(3, 10.6, 10.7)];
    const { change } = detectAlertSnapshotChange(
      prev,
      next,
      PriceCandleMode.Candles,
      0,
    );
    expect(change.kind).toBe('bar_closed');
    expect(change.direction).toBe('up');
  });
});
