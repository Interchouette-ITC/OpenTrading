// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { OhlcCandle } from '../load/chart.service';
import {
  candleDirection,
  canApplyIncrementalBarUpdate,
  canIncrementallyApplyToSeries,
  canIncrementallyUpdateLastBar,
  createExchangeBarCloseState,
  detectCandleSnapshotChange,
  detectCandleSnapshotChangeWithState,
  ohlcCandlesEqual,
  requiresFullSeriesRefresh,
} from './candle-close.util';

function candle(openTime: number, open: number, close: number): OhlcCandle {
  return {
    open_time: openTime,
    open,
    high: Math.max(open, close) + 0.5,
    low: Math.min(open, close) - 0.5,
    close,
    volume: 10,
  };
}

describe('candle-close.util', () => {
  it('classifies bullish, bearish, and flat bars', () => {
    expect(candleDirection(candle(1, 10, 11))).toBe('up');
    expect(candleDirection(candle(1, 11, 10))).toBe('down');
    expect(candleDirection(candle(1, 10, 10))).toBe('flat');
  });

  it('detects bar_closed when a new forming bar is appended', () => {
    const state = createExchangeBarCloseState();
    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    detectCandleSnapshotChangeWithState(prev, prev, state);
    const next = [...prev, candle(3, 10.6, 10.7)];
    const { change } = detectCandleSnapshotChangeWithState(prev, next, state);
    expect(change.kind).toBe('bar_closed');
    expect(change.closedBarIndex).toBe(1);
    expect(change.direction).toBe('up');
    expect(change.closedBar?.open_time).toBe(2);
  });

  it('detects bar_closed when rolling window shifts without length change', () => {
    const state = createExchangeBarCloseState();
    const prev = [
      candle(100, 10, 10.4),
      candle(200, 10.4, 10.5),
      candle(300, 10.5, 10.55),
    ];
    detectCandleSnapshotChangeWithState([], prev, state);

    const next = [
      candle(200, 10.4, 10.5),
      candle(300, 10.5, 10.62),
      candle(400, 10.62, 10.7),
    ];

    const { change } = detectCandleSnapshotChangeWithState(prev, next, state);
    expect(change.kind).toBe('bar_closed');
    expect(change.closedBar?.open_time).toBe(300);
    expect(change.direction).toBe('up');
  });

  it('detects bar_closed when a 120-bar window rolls forward without length+1', () => {
    const state = createExchangeBarCloseState();
    const limit = 120;
    const stepMs = 60_000;
    const prev = Array.from({ length: limit }, (_, index) => {
      const openTime = (index + 1) * stepMs;
      const open = 10 + index * 0.01;
      return candle(openTime, open, open + 0.001);
    });
    detectCandleSnapshotChangeWithState([], prev, state);

    const lastBar = prev[prev.length - 1];
    expect(lastBar).toBeDefined();
    const lastOpenTime = lastBar?.open_time ?? 0;
    const next = [
      ...prev.slice(1),
      candle(lastOpenTime + stepMs, 11.2, 11.201),
    ];
    expect(next.length).toBe(limit);

    const { change } = detectCandleSnapshotChangeWithState(prev, next, state);
    expect(change.kind).toBe('bar_closed');
    expect(change.closedBar?.open_time).toBe(lastOpenTime);
    expect(change.direction).toBe('up');
  });

  it('ignores forming-bar tick updates', () => {
    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    const next = [prev[0], { ...prev[1], close: 10.65 }];
    expect(detectCandleSnapshotChange(prev, next).kind).toBe('forming_update');
  });

  it('ohlcCandlesEqual compares full row fields', () => {
    const a = candle(1, 10, 11);
    const b = { ...a };
    expect(ohlcCandlesEqual(a, b)).toBe(true);
    expect(ohlcCandlesEqual(a, { ...b, close: 11.01 })).toBe(false);
  });

  it('canIncrementallyUpdateLastBar allows forming tick and single bar append', () => {
    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    const forming = [candle(1, 10, 10.5), candle(2, 10.4, 10.7)];
    expect(canIncrementallyUpdateLastBar(prev, forming)).toBe(true);

    const appended = [...prev, candle(3, 10.6, 10.7)];
    expect(canIncrementallyUpdateLastBar(prev, appended)).toBe(true);
  });

  it('canIncrementallyUpdateLastBar rejects full series refresh', () => {
    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    const refresh = [candle(10, 11, 11.5), candle(20, 12, 12.5)];
    expect(canIncrementallyUpdateLastBar(prev, refresh)).toBe(false);
  });

  it('requiresFullSeriesRefresh detects rolling shrink and head shift', () => {
    const prev = [candle(100, 10, 10.4), candle(200, 10.4, 10.5)];
    expect(requiresFullSeriesRefresh(prev, [prev[0] as OhlcCandle])).toBe(true);
    expect(
      requiresFullSeriesRefresh(prev, [
        candle(200, 10.4, 10.5),
        candle(300, 10.5, 10.6),
      ]),
    ).toBe(true);
  });

  it('canApplyIncrementalBarUpdate allows forming tick and tail append only', () => {
    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    const forming = [candle(1, 10, 10.5), candle(2, 10.4, 10.7)];
    expect(canApplyIncrementalBarUpdate(prev, forming)).toBe(true);
    expect(
      canApplyIncrementalBarUpdate(prev, [...prev, candle(3, 10.6, 10.7)]),
    ).toBe(true);
    expect(
      canApplyIncrementalBarUpdate(prev, [
        candle(200, 10.4, 10.5),
        candle(300, 10.5, 10.6),
      ]),
    ).toBe(false);
  });

  it('canIncrementallyApplyToSeries allows tail append and blocks stale shrink', () => {
    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    const forming = [candle(1, 10, 10.5), candle(2, 10.4, 10.7)];
    const appended = [...prev, candle(3, 10.6, 10.7)];
    expect(canIncrementallyApplyToSeries(2, prev, forming)).toBe(true);
    expect(canIncrementallyApplyToSeries(2, prev, appended)).toBe(true);
    expect(canIncrementallyApplyToSeries(3, prev, forming)).toBe(false);
    expect(canIncrementallyApplyToSeries(2, prev, prev.slice(0, 1))).toBe(
      false,
    );
  });
});
