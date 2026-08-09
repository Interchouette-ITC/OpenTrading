// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeAll, describe, expect, it } from 'vitest';
import { PriceCandleMode } from '../../types/center-chart.types';
import { ensureOpenTradingWasmForTests } from '../../testing/ensure-open-trading-wasm-for-tests';
import candlePaintSealGolden from '../../testing/goldens/candle-paint-seal-sample.json';
import ahPaintSealGolden from '../../testing/goldens/ah-paint-seal-sample.json';
import ohlcSample from '../../testing/goldens/price-candles-ohlc-sample.json';
import type { OhlcCandle } from '../load/chart.service';
import { buildHeikinAshiCandlestickData } from '../indicators/indicator-data.util';
import { buildPriceCandlePaintSeal } from './price-candle-paint-seal.util';

describe('buildPriceCandlePaintSeal', () => {
  beforeAll(async () => {
    await ensureOpenTradingWasmForTests();
  });

  it('matches the sample golden for Candles', () => {
    const seal = buildPriceCandlePaintSeal(
      PriceCandleMode.Candles,
      [
        { time: 1 as never, open: 10, high: 12, low: 9, close: 11 },
        { time: 2 as never, open: 11, high: 13, low: 10, close: 10.5 },
        { time: 3 as never, open: 10.5, high: 10.5, low: 10.5, close: 10.5 },
      ],
      { from: 8, to: 14 },
    );
    expect(seal).toEqual(candlePaintSealGolden);
  });

  it('matches the AH sample golden from packed HA series', () => {
    const points = buildHeikinAshiCandlestickData(ohlcSample as OhlcCandle[]);
    const seal = buildPriceCandlePaintSeal(PriceCandleMode.HeikinAshi, points, {
      from: 8,
      to: 14,
    });
    expect(seal).toEqual(ahPaintSealGolden);
    expect(seal.seriesLength).toBe(seal.candleCount);
  });

  it('marks AH event name and yCoversWicks false when scale is tight', () => {
    const seal = buildPriceCandlePaintSeal(
      PriceCandleMode.HeikinAshi,
      [{ time: 1 as never, open: 10, high: 12, low: 9, close: 11 }],
      { from: 10, to: 11 },
    );
    expect(seal.event).toBe('ah_paint_seal');
    expect(seal.yCoversWicks).toBe(false);
    expect(seal.upCount).toBe(1);
  });

  it('empty points yield zero wicks and seriesLength 0', () => {
    const seal = buildPriceCandlePaintSeal(PriceCandleMode.Candles, [], null);
    expect(seal.candleCount).toBe(0);
    expect(seal.seriesLength).toBe(0);
    expect(seal.wickHigh).toBe(0);
    expect(seal.wickLow).toBe(0);
    expect(seal.yCoversWicks).toBe(false);
    expect(seal.firstTime).toBeNull();
    expect(seal.lastTime).toBeNull();
  });
});
