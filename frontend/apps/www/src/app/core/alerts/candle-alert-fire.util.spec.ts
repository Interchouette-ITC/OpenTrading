// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { CandleSoundAlert } from '../types/alert.types';
import { PriceCandleMode } from '../types/center-chart.types';
import { MarketType } from '../market/market-type.util';
import { resolveCandleAlertFire } from './candle-alert-fire.util';

function candle(open: number, close: number): OhlcCandle {
  return {
    open_time: 1,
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
    name: 'Test',
    enabled: true,
    symbol: 'BTCUSDT',
    exchangeId: 1,
    interval: '3m',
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

describe('candle-alert-fire.util', () => {
  it('skips down sound when playOnDown is false', () => {
    const closed = candle(10, 9);
    closed.open_time = 42_000;
    const decision = resolveCandleAlertFire({
      alert: baseAlert({ playOnDown: false }),
      change: {
        kind: 'bar_closed',
        direction: 'down',
        closedBar: closed,
        closedBarIndex: 0,
      },
      candles: [closed],
      evaluationCandles: [closed],
      barIndex: 0,
      filtersPassed: true,
    });
    expect(decision).toBeNull();
  });

  it('includes closedBarOpenTime in payload', () => {
    const closed = candle(10, 11);
    closed.open_time = 1_704_000_000_000;
    const decision = resolveCandleAlertFire({
      alert: baseAlert(),
      change: {
        kind: 'bar_closed',
        direction: 'up',
        closedBar: closed,
        closedBarIndex: 0,
      },
      candles: [closed],
      evaluationCandles: [closed],
      barIndex: 0,
      filtersPassed: true,
      formingBarOpenTime: 1_704_000_180_000,
    });
    expect(decision?.payload.closedBarOpenTime).toBe(1_704_000_000_000);
    expect(decision?.payload.formingBarOpenTime).toBe(1_704_000_180_000);
  });

  it('uses per-direction volume on fire decision', () => {
    const closed = candle(10, 11);
    const decision = resolveCandleAlertFire({
      alert: baseAlert({ volumeUp: 0.4 }),
      change: {
        kind: 'bar_closed',
        direction: 'up',
        closedBar: closed,
        closedBarIndex: 0,
      },
      candles: [closed],
      evaluationCandles: [closed],
      barIndex: 0,
      filtersPassed: true,
    });
    expect(decision?.volume).toBe(0.4);
  });

  it('returns up sound on bullish bar close', () => {
    const closed = candle(10, 11);
    const decision = resolveCandleAlertFire({
      alert: baseAlert(),
      change: {
        kind: 'bar_closed',
        direction: 'up',
        closedBar: closed,
        closedBarIndex: 0,
      },
      candles: [closed],
      evaluationCandles: [closed],
      barIndex: 0,
      filtersPassed: true,
    });
    expect(decision?.soundId).toBe('tone-01-lumen');
    expect(decision?.payload.direction).toBe('up');
  });

  it('skips when indicator filters fail', () => {
    const closed = candle(10, 9);
    const decision = resolveCandleAlertFire({
      alert: baseAlert({
        filters: [{ indicatorId: 'rsi', output: 'value', op: 'lt', value: 30 }],
      }),
      change: {
        kind: 'bar_closed',
        direction: 'down',
        closedBar: closed,
        closedBarIndex: 0,
      },
      candles: [closed],
      evaluationCandles: [closed],
      barIndex: 0,
      filtersPassed: false,
    });
    expect(decision).toBeNull();
  });

  it('includes Heikin Ashi in summary for HA alerts', () => {
    const closed = candle(10, 9);
    const decision = resolveCandleAlertFire({
      alert: baseAlert({ candleSource: PriceCandleMode.HeikinAshi }),
      change: {
        kind: 'bar_closed',
        direction: 'down',
        closedBar: closed,
        closedBarIndex: 0,
      },
      candles: [closed],
      evaluationCandles: [candle(10, 11)],
      barIndex: 0,
      filtersPassed: true,
    });
    expect(decision?.soundId).toBe('tone-02-cobalt');
    expect(decision?.summary).toContain('Heikin Ashi');
    expect(decision?.payload.candleSource).toBe(PriceCandleMode.HeikinAshi);
  });
});
