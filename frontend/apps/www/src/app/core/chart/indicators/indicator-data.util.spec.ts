// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeAll, describe, expect, it } from 'vitest';
import type { OhlcCandle } from '../load/chart.service';
import { PriceCandleMode } from '../../types/center-chart.types';
import { ensureOpenTradingWasmForTests } from '../../testing/ensure-open-trading-wasm-for-tests';
import ohlcSample from '../../testing/goldens/price-candles-ohlc-sample.json';
import haCandlestickGolden from '../../testing/goldens/heikin-ashi-candlestick-sample.json';
import {
  buildHeikinAshiCandlestickData,
  buildOhlcCandlestickData,
  buildPriceCandlestickData,
} from './indicator-data.util';
import { openTimeMsToUtcTimestamp } from '../sync/chart-time.util';

const FIXTURE = ohlcSample as OhlcCandle[];

describe('buildPriceCandlestickData packing', () => {
  beforeAll(async () => {
    await ensureOpenTradingWasmForTests();
  });

  it('Candles path is OHLC identity with open_time timestamps', () => {
    const data = buildPriceCandlestickData(FIXTURE, PriceCandleMode.Candles);
    expect(data).toHaveLength(FIXTURE.length);
    expect(data).toEqual(buildOhlcCandlestickData(FIXTURE));
    for (let i = 0; i < FIXTURE.length; i++) {
      const candle = FIXTURE[i];
      const point = data[i];
      expect(candle).toBeDefined();
      expect(point).toBeDefined();
      if (!candle || !point || !('open' in point)) {
        throw new Error('expected candlestick point');
      }
      expect(point.time).toBe(openTimeMsToUtcTimestamp(candle.open_time));
      expect(point.open).toBe(candle.open);
      expect(point.high).toBe(candle.high);
      expect(point.low).toBe(candle.low);
      expect(point.close).toBe(candle.close);
    }
  });

  it('HA path length and times match input open_time; values match golden', () => {
    const data = buildPriceCandlestickData(FIXTURE, PriceCandleMode.HeikinAshi);
    expect(data).toHaveLength(FIXTURE.length);
    expect(data).toEqual(buildHeikinAshiCandlestickData(FIXTURE));
    expect(data).toEqual(haCandlestickGolden);
    for (let i = 0; i < FIXTURE.length; i++) {
      const candle = FIXTURE[i];
      const point = data[i];
      expect(candle).toBeDefined();
      expect(point).toBeDefined();
      if (!candle || !point) {
        throw new Error('expected HA point');
      }
      expect(point.time).toBe(openTimeMsToUtcTimestamp(candle.open_time));
    }
  });

  it('empty input yields empty series for both modes', () => {
    expect(buildPriceCandlestickData([], PriceCandleMode.Candles)).toEqual([]);
    expect(buildPriceCandlestickData([], PriceCandleMode.HeikinAshi)).toEqual(
      [],
    );
  });
});
