// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1
/**
 * @vitest-environment jsdom
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CandleAlertEvaluatorService } from './candle-alert-evaluator.service';
import { AlertStoreService } from './alert-store.service';
import { AlertAudioService } from './alert-audio.service';
import type { AlertPlayOutcome } from './alert-audio.service';
import { AlertOhlcFeedService } from './alert-ohlc-feed.service';
import { AlertWorkerService } from '../workers/alert-worker.service';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { CandleSoundAlert } from '../types/alert.types';
import { PriceCandleMode } from '../types/center-chart.types';
import { MarketType } from '../market/market-type.util';
import { evaluateAlertsBatch } from './alert-evaluate.util';

describe('CandleAlertEvaluatorService', () => {
  let feedCallback: ((candles: OhlcCandle[]) => void) | null = null;
  const playForAlert = vi.fn(
    async (): Promise<AlertPlayOutcome> => ({
      played: true,
      soundId: 'tone-01-lumen',
    }),
  );
  const recordFiring = vi.fn();
  const preloadSoundIds = vi.fn();
  const ensureGlobalUnlock = vi.fn();
  const watch = vi.fn((_key: unknown, cb: (candles: OhlcCandle[]) => void) => {
    feedCallback = cb;
    return () => {
      feedCallback = null;
    };
  });

  const evaluateAlerts = vi.fn(
    async (input: Parameters<typeof evaluateAlertsBatch>[0]) =>
      evaluateAlertsBatch(input),
  );

  const alert: CandleSoundAlert = {
    id: 'alert-1',
    kind: 'candle_sound',
    name: 'BTC 3m',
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
  };

  beforeEach(() => {
    feedCallback = null;
    playForAlert.mockClear();
    recordFiring.mockClear();
    preloadSoundIds.mockClear();
    ensureGlobalUnlock.mockClear();
    evaluateAlerts.mockClear();
    playForAlert.mockResolvedValue({
      played: true,
      soundId: 'tone-01-lumen',
    });

    TestBed.configureTestingModule({
      providers: [
        CandleAlertEvaluatorService,
        {
          provide: AlertStoreService,
          useValue: {
            enabledCandleSoundAlerts: signal([alert]),
            recordFiring,
          },
        },
        {
          provide: AlertAudioService,
          useValue: { playForAlert, preloadSoundIds, ensureGlobalUnlock },
        },
        {
          provide: AlertOhlcFeedService,
          useValue: { watch },
        },
        {
          provide: AlertWorkerService,
          useValue: { evaluateAlerts },
        },
      ],
    });
    TestBed.inject(CandleAlertEvaluatorService);
    TestBed.flushEffects();
  });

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

  it('preloads sounds and unlocks audio on startup', () => {
    expect(ensureGlobalUnlock).toHaveBeenCalled();
    expect(preloadSoundIds).toHaveBeenCalled();
  });

  it('plays sound when a bar closes', async () => {
    expect(watch).toHaveBeenCalled();
    expect(feedCallback).toBeTruthy();
    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    feedCallback?.(prev);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const next = [...prev, candle(3, 10.6, 10.7)];
    feedCallback?.(next);
    await vi.waitFor(() => {
      expect(playForAlert).toHaveBeenCalled();
    });
    expect(evaluateAlerts).toHaveBeenCalled();
    expect(playForAlert).toHaveBeenCalledWith('tone-01-lumen', {
      alertId: 'alert-1',
      volumeOverride: 0.75,
    });
    expect(recordFiring).toHaveBeenCalled();
    const payload = recordFiring.mock.calls[0]?.[3];
    expect(payload?.audioPlayed).toBe(true);
  });

  it('records history even when audio is skipped', async () => {
    playForAlert.mockResolvedValueOnce({
      played: false,
      skipReason: 'muted',
      soundId: 'tone-01-lumen',
    });

    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    feedCallback?.(prev);
    await new Promise((resolve) => setTimeout(resolve, 0));
    feedCallback?.([...prev, candle(3, 10.6, 10.7)]);

    await vi.waitFor(() => {
      expect(recordFiring).toHaveBeenCalled();
    });
    const payload = recordFiring.mock.calls[0]?.[3];
    expect(payload?.audioPlayed).toBe(false);
    expect(payload?.audioSkipReason).toBe('muted');
  });

  it('does not play on forming-bar updates', async () => {
    const prev = [candle(1, 10, 10.5), candle(2, 10.4, 10.6)];
    feedCallback?.(prev);
    feedCallback?.([prev[0], { ...prev[1], close: 10.65 }]);
    await Promise.resolve();
    expect(playForAlert).not.toHaveBeenCalled();
  });
});
