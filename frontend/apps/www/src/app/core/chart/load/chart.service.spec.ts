// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ChartService, type OhlcCandle } from './chart.service';
import { MarketType } from '../../market/market-type.util';
import { API_PREFIX } from '../../constants/api.constants';

function candle(openTime: number): OhlcCandle {
  return {
    open_time: openTime,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
    volume: 10,
  };
}

function candles(count: number): OhlcCandle[] {
  return Array.from({ length: count }, (_, i) => candle(i + 1));
}

describe('ChartService OHLC load cache', () => {
  let service: ChartService;
  let httpMock: HttpTestingController;
  const symbol = 'XMRUSDT';
  const exchangeId = 2;
  const ohlcUrl = `${API_PREFIX}/markets/${symbol}/ohlc`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ChartService],
    });
    service = TestBed.inject(ChartService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  async function flushMicrotasks(): Promise<void> {
    await Promise.resolve();
  }

  function expectOneOhlc(limit: string) {
    const req = httpMock.expectOne((r) => r.url === ohlcUrl);
    expect(req.request.params.get('limit')).toBe(limit);
    return req;
  }

  it('coalesces concurrent 1000 + 3650 into one HTTP with max limit', async () => {
    let small: OhlcCandle[] = [];
    let large: OhlcCandle[] = [];

    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 1000)
      .subscribe((c) => {
        small = c;
      });
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 3650)
      .subscribe((c) => {
        large = c;
      });

    await flushMicrotasks();

    const reqs = httpMock.match((r) => r.url === ohlcUrl);
    expect(reqs).toHaveLength(1);
    expect(reqs[0].request.params.get('limit')).toBe('3650');

    const body = candles(3650);
    reqs[0].flush(body);

    expect(large).toHaveLength(3650);
    expect(small).toHaveLength(1000);
    expect(small[0]?.open_time).toBe(body[2650]?.open_time);
    expect(small[999]?.open_time).toBe(body[3649]?.open_time);
  });

  it('serves a smaller limit from cache without a new HTTP', async () => {
    let first: OhlcCandle[] = [];
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 3650)
      .subscribe((c) => {
        first = c;
      });
    await flushMicrotasks();
    expectOneOhlc('3650').flush(candles(3650));
    expect(first).toHaveLength(3650);

    let second: OhlcCandle[] = [];
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 1000)
      .subscribe((c) => {
        second = c;
      });
    await flushMicrotasks();

    httpMock.expectNone((r) => r.url === ohlcUrl);
    expect(second).toHaveLength(1000);
  });

  it('keeps the same key cached across many later loads (no TTL flush)', async () => {
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 3650)
      .subscribe();
    await flushMicrotasks();
    expectOneOhlc('3650').flush(candles(3650));

    for (let i = 0; i < 20; i++) {
      let got: OhlcCandle[] = [];
      service
        .getOhlc(
          symbol,
          exchangeId,
          MarketType.Spot,
          '1d',
          i % 2 === 0 ? 1000 : 3650,
        )
        .subscribe((c) => {
          got = c;
        });
      await flushMicrotasks();
      expect(got.length).toBe(i % 2 === 0 ? 1000 : 3650);
    }

    httpMock.expectNone((r) => r.url === ohlcUrl);
  });

  it('getOhlcDaily reuses the same 1d cache as getOhlc', async () => {
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 3650)
      .subscribe();
    await flushMicrotasks();
    expectOneOhlc('3650').flush(candles(3650));

    let daily: OhlcCandle[] = [];
    service
      .getOhlcDaily(symbol, exchangeId, 1000, MarketType.Spot)
      .subscribe((c) => {
        daily = c;
      });
    await flushMicrotasks();

    httpMock.expectNone((r) => r.url === ohlcUrl);
    expect(daily).toHaveLength(1000);
  });

  it('shares an in-flight larger request with a later smaller subscriber', async () => {
    let large: OhlcCandle[] = [];
    let small: OhlcCandle[] = [];

    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 3650)
      .subscribe((c) => {
        large = c;
      });
    await flushMicrotasks();

    const req = expectOneOhlc('3650');

    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 1000)
      .subscribe((c) => {
        small = c;
      });
    await flushMicrotasks();

    httpMock.expectNone((r) => r.url === ohlcUrl);

    const body = candles(3650);
    req.flush(body);

    expect(large).toHaveLength(3650);
    expect(small).toHaveLength(1000);
    expect(small[0]?.open_time).toBe(body[2650]?.open_time);
  });

  it('upgrades cache with a second HTTP when a larger limit is needed later', async () => {
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 1000)
      .subscribe();
    await flushMicrotasks();
    expectOneOhlc('1000').flush(candles(1000));

    let large: OhlcCandle[] = [];
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 3650)
      .subscribe((c) => {
        large = c;
      });
    await flushMicrotasks();

    expectOneOhlc('3650').flush(candles(3650));
    expect(large).toHaveLength(3650);

    let smallAgain: OhlcCandle[] = [];
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 1000)
      .subscribe((c) => {
        smallAgain = c;
      });
    await flushMicrotasks();
    httpMock.expectNone((r) => r.url === ohlcUrl);
    expect(smallAgain).toHaveLength(1000);
  });

  it('does not share cache across different symbols', async () => {
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 3650)
      .subscribe();
    await flushMicrotasks();
    expectOneOhlc('3650').flush(candles(3650));

    const otherUrl = `${API_PREFIX}/markets/BTCUSDT/ohlc`;
    service
      .getOhlc('BTCUSDT', exchangeId, MarketType.Spot, '1d', 1000)
      .subscribe();
    await flushMicrotasks();

    const req = httpMock.expectOne((r) => r.url === otherUrl);
    expect(req.request.params.get('limit')).toBe('1000');
    req.flush(candles(1000));
  });

  it('does not cache an empty OHLC response from HTTP errors', async () => {
    let first: OhlcCandle[] = [];
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 1000)
      .subscribe((c) => {
        first = c;
      });
    await flushMicrotasks();
    expectOneOhlc('1000').flush([], { status: 500, statusText: 'Error' });
    // catchError maps failures to []; must not stick in the session cache.
    expect(first).toEqual([]);

    let second: OhlcCandle[] = [];
    service
      .getOhlc(symbol, exchangeId, MarketType.Spot, '1d', 1000)
      .subscribe((c) => {
        second = c;
      });
    await flushMicrotasks();
    expectOneOhlc('1000').flush(candles(1000));
    expect(second).toHaveLength(1000);
  });
});
