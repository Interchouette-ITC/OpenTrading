// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { OhlcCandle } from '../load/chart.service';
import { ensureOpenTradingWasmForTests } from '../../testing/ensure-open-trading-wasm-for-tests';
import ohlcSample from '../../testing/goldens/price-candles-ohlc-sample.json';
import { buildHeikinAshiCandlestickData } from '../indicators/indicator-data.util';
import {
  clearHeikinAshiSeriesCache,
  getCachedHeikinAshiCandlestickData,
  getCachedHeikinAshiLastBar,
} from './heikin-ashi-series.cache';

const FIXTURE = ohlcSample as OhlcCandle[];

describe('heikin-ashi-series.cache', () => {
  beforeAll(async () => {
    await ensureOpenTradingWasmForTests();
  });

  beforeEach(() => {
    clearHeikinAshiSeriesCache();
  });

  it('matches uncached WASM full rebuild', () => {
    const cached = getCachedHeikinAshiCandlestickData(FIXTURE);
    expect(cached).toEqual(buildHeikinAshiCandlestickData(FIXTURE));
  });

  it('returns same reference on identical fingerprint', () => {
    const first = getCachedHeikinAshiCandlestickData(FIXTURE);
    const second = getCachedHeikinAshiCandlestickData(FIXTURE);
    expect(second).toBe(first);
  });

  it('incremental last-bar tick matches full rebuild', () => {
    getCachedHeikinAshiCandlestickData(FIXTURE);
    const ticked = FIXTURE.map((c, i) =>
      i === FIXTURE.length - 1
        ? { ...c, close: c.close + 1, high: c.high + 1 }
        : c,
    );
    const incremental = getCachedHeikinAshiCandlestickData(ticked);
    clearHeikinAshiSeriesCache();
    const full = getCachedHeikinAshiCandlestickData(ticked);
    expect(incremental).toEqual(full);
    expect(getCachedHeikinAshiLastBar(ticked)).toEqual(full[full.length - 1]);
  });

  it('incremental append matches full rebuild', () => {
    const base = FIXTURE.slice(0, -1);
    getCachedHeikinAshiCandlestickData(base);
    const appended = FIXTURE;
    const incremental = getCachedHeikinAshiCandlestickData(appended);
    clearHeikinAshiSeriesCache();
    const full = getCachedHeikinAshiCandlestickData(appended);
    expect(incremental).toEqual(full);
  });
});
