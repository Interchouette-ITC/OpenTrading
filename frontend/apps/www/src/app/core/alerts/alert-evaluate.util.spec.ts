// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { CandleSoundAlert } from '../types/alert.types';
import { PriceCandleMode } from '../types/center-chart.types';
import { MarketType } from '../market/market-type.util';
import {
  createAlertEvalRuntime,
  evaluateAlertOnSnapshot,
} from './alert-evaluate.util';

function candle(openTime: number, open: number, close: number): OhlcCandle {
  return {
    open_time: openTime,
    open,
    high: Math.max(open, close),
    low: Math.min(open, close),
    close,
    volume: 1,
  };
}

function baseAlert(
  overrides: Partial<CandleSoundAlert> = {},
): CandleSoundAlert {
  return {
    id: 'a1',
    kind: 'candle_sound',
    name: 'test',
    enabled: true,
    symbol: 'BTCUSDT',
    exchangeId: 1,
    interval: '1m',
    candleSource: PriceCandleMode.Candles,
    marketType: MarketType.Spot,
    cooldownMs: 0,
    createdAt: '',
    updatedAt: '',
    soundUpId: 'tone-01-lumen',
    soundDownId: 'tone-02-cobalt',
    soundFlatId: 'tone-01-lumen',
    playOnUp: true,
    playOnDown: true,
    playOnFlat: false,
    volumeUp: 0.75,
    volumeDown: 0.75,
    volumeFlat: 0.75,
    ...overrides,
  };
}

describe('alert-evaluate.util', () => {
  it('fires once per closed bar open_time (bar dedupe)', () => {
    const alert = baseAlert();
    let runtime = createAlertEvalRuntime();
    const prev = [candle(100, 10, 10.5), candle(200, 10.4, 10.6)];
    const first = evaluateAlertOnSnapshot(alert, prev, runtime);
    runtime = first.runtime;

    const next = [...prev, candle(300, 10.6, 10.7)];
    const closed = evaluateAlertOnSnapshot(alert, next, runtime);
    expect(closed.fire).not.toBeNull();
    expect(closed.trace.skipReason).toBeNull();
    runtime = closed.runtime;

    const duplicateClose = evaluateAlertOnSnapshot(
      alert,
      [
        candle(100, 10, 10.5),
        candle(200, 10.4, 10.55),
        candle(300, 10.55, 10.6),
      ],
      {
        ...runtime,
        lastFiredBarOpenTime: 200,
        previousCandles: [candle(100, 10, 10.5), candle(200, 10.4, 10.5)],
        exchangeBarCloseState: { lastFormingOpenTime: 200 },
      },
    );
    expect(duplicateClose.fire).toBeNull();
    expect(duplicateClose.trace.skipReason).toBe('dedupe_bar');
  });

  it('does not fire on forming updates', () => {
    const alert = baseAlert();
    let runtime = createAlertEvalRuntime();
    const prev = [candle(100, 10, 10.5), candle(200, 10.4, 10.6)];
    runtime = evaluateAlertOnSnapshot(alert, prev, runtime).runtime;
    const tick = evaluateAlertOnSnapshot(
      alert,
      [prev[0], { ...prev[1], close: 10.65 }],
      runtime,
    );
    expect(tick.fire).toBeNull();
    expect(tick.trace.changeKind).toBe('forming_update');
  });

  it('does not fire on flat close when playOnFlat is false', () => {
    const alert = baseAlert({ playOnFlat: false });
    let runtime = createAlertEvalRuntime();
    const prev = [candle(100, 10, 10.5), candle(200, 10.4, 10.4)];
    runtime = evaluateAlertOnSnapshot(alert, prev, runtime).runtime;

    const next = [...prev, candle(300, 10.4, 10.4)];
    const result = evaluateAlertOnSnapshot(alert, next, runtime);
    expect(result.fire).toBeNull();
    expect(result.trace.skipReason).toBe('no_sound');
    expect(result.trace.direction).toBe('flat');
  });
});
