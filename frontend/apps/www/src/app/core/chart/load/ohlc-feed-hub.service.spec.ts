// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1
/**
 * @vitest-environment jsdom
 */

import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OhlcFeedHubService } from './ohlc-feed-hub.service';
import { ChartService, type OhlcCandle } from './chart.service';
import { WATCHLIST_FORCE_REST_MODE } from '../../config/watchlist-mode.token';

function candle(openTime: number): OhlcCandle {
  return {
    open_time: openTime,
    open: 10,
    high: 11,
    low: 9,
    close: 10.5,
    volume: 1,
  };
}

describe('OhlcFeedHubService', () => {
  let service: OhlcFeedHubService;

  class MockWebSocket {
    static openCount = 0;
    static last: MockWebSocket | null = null;
    onopen: (() => void) | null = null;
    onmessage: ((event: MessageEvent) => void) | null = null;
    onclose: (() => void) | null = null;
    onerror: (() => void) | null = null;
    readonly send = vi.fn();
    readonly close = vi.fn();

    constructor(_url: string) {
      MockWebSocket.openCount += 1;
      MockWebSocket.last = this;
      queueMicrotask(() => {
        MockWebSocket.last?.onopen?.();
      });
    }
  }

  beforeEach(() => {
    MockWebSocket.last = null;
    MockWebSocket.openCount = 0;
    vi.stubGlobal('WebSocket', MockWebSocket);

    TestBed.configureTestingModule({
      providers: [
        OhlcFeedHubService,
        { provide: ChartService, useValue: { getOhlc: vi.fn() } },
        { provide: WATCHLIST_FORCE_REST_MODE, useValue: false },
      ],
    });

    service = TestBed.inject(OhlcFeedHubService);
  });

  it('shares one WebSocket for two listeners on the same feed key', () => {
    const firstSnapshots: OhlcCandle[][] = [];
    const secondSnapshots: OhlcCandle[][] = [];

    const unsubA = service.watch(
      { symbol: 'BTCUSDT', exchangeId: 1, interval: '1m', limit: 120 },
      (candles) => {
        firstSnapshots.push(candles);
      },
    );
    const unsubB = service.watch(
      { symbol: 'BTCUSDT', exchangeId: 1, interval: '1m', limit: 120 },
      (candles) => {
        secondSnapshots.push(candles);
      },
    );

    expect(MockWebSocket.openCount).toBe(1);
    expect(MockWebSocket.last).not.toBeNull();

    const fullSnapshot = Array.from({ length: 120 }, (_, index) =>
      candle((index + 1) * 60_000),
    );
    MockWebSocket.last?.onmessage?.({
      data: JSON.stringify({ type: 'snapshot', candles: fullSnapshot }),
    } as MessageEvent);

    expect(firstSnapshots).toHaveLength(1);
    expect(secondSnapshots).toHaveLength(1);
    expect(firstSnapshots[0]).toHaveLength(120);
    expect(secondSnapshots[0]).toHaveLength(120);
    expect(firstSnapshots[0]?.[0]?.open_time).toBe(fullSnapshot[0]?.open_time);

    unsubA();
    unsubB();
  });
});
