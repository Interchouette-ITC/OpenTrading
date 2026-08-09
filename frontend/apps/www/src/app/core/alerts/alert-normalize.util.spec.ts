// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import type { CandleSoundAlert, ConditionAlert } from '../types/alert.types';
import { PriceCandleMode } from '../types/center-chart.types';
import { MarketType } from '../market/market-type.util';
import { normalizeAlertDefinition } from './alert-normalize.util';

function candleAlert(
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
    cooldownMs: 1000,
    createdAt: '',
    updatedAt: '',
    soundUpId: 'tone-10-mirage',
    soundDownId: 'tone-06-knell',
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

describe('alert-normalize.util', () => {
  it('keeps catalog sound ids on load', () => {
    const normalized = normalizeAlertDefinition(candleAlert());
    expect(normalized).toMatchObject({
      kind: 'candle_sound',
      soundUpId: 'tone-10-mirage',
      soundDownId: 'tone-06-knell',
      soundFlatId: 'tone-01-lumen',
      volumeUp: 0.75,
      volumeDown: 0.75,
      volumeFlat: 0.75,
    });
  });

  it('returns null when candle source is missing', () => {
    expect(
      normalizeAlertDefinition(
        candleAlert({ candleSource: undefined as unknown as PriceCandleMode }),
      ),
    ).toBeNull();
  });

  it('defaults missing per-direction volumes on load', () => {
    const normalized = normalizeAlertDefinition(
      candleAlert({
        volumeUp: undefined as unknown as number,
        volumeDown: undefined as unknown as number,
        volumeFlat: undefined as unknown as number,
      }),
    );
    expect(normalized?.kind).toBe('candle_sound');
    if (normalized?.kind === 'candle_sound') {
      expect(normalized.volumeUp).toBe(0.75);
      expect(normalized.volumeDown).toBe(0.75);
      expect(normalized.volumeFlat).toBe(0.75);
    }
  });

  it('falls back unknown sound ids to the default', () => {
    const candle = normalizeAlertDefinition(
      candleAlert({ soundReversalId: 'not-a-catalog-id' }),
    );
    expect(candle?.kind).toBe('candle_sound');
    if (candle?.kind === 'candle_sound') {
      expect(candle.soundReversalId).toBe('tone-01-lumen');
    }

    const condition: ConditionAlert = {
      id: 'c1',
      kind: 'condition',
      name: 'RSI',
      enabled: true,
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '1h',
      candleSource: PriceCandleMode.Candles,
      marketType: MarketType.Spot,
      cooldownMs: 1000,
      createdAt: '',
      updatedAt: '',
      logic: 'all',
      conditions: [],
      oneShot: false,
      notify: {
        soundId: 'not-a-catalog-id',
        ttsEnabled: false,
        ttsTemplate: '',
        voiceProfile: 'default',
      },
    };
    const normalizedCondition = normalizeAlertDefinition(condition);
    expect(normalizedCondition?.kind).toBe('condition');
    if (normalizedCondition?.kind === 'condition') {
      expect(normalizedCondition.notify.soundId).toBe('tone-01-lumen');
    }
  });
});
