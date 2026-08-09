// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  normalizeAlertDefinition,
  parseAlertCandleSource,
} from './alert-normalize';
import type { CandleSoundAlert } from './alert-types';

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
    candleSource: 'candles',
    marketType: 'spot',
    cooldownMs: 1000,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    soundUpId: 'tone-01-lumen',
    soundDownId: 'tone-02-cobalt',
    playOnUp: true,
    playOnDown: true,
    playOnFlat: false,
    soundFlatId: 'tone-01-lumen',
    volumeUp: 0.75,
    volumeDown: 0.75,
    volumeFlat: 0.75,
    ...overrides,
  };
}

describe('alert-normalize', () => {
  it('returns null when candleSource is missing', () => {
    expect(
      normalizeAlertDefinition(
        candleAlert({ candleSource: undefined as unknown as 'candles' }),
      ),
    ).toBeNull();
  });

  it('returns null for invalid candleSource', () => {
    expect(
      normalizeAlertDefinition(
        candleAlert({ candleSource: 'invalid' as 'candles' }),
      ),
    ).toBeNull();
  });

  it('accepts valid candle sources', () => {
    expect(parseAlertCandleSource('heikinAshi')).toBe('heikinAshi');
    expect(parseAlertCandleSource('renko')).toBe('renko');
  });

  it('falls back unknown sound ids to the default', () => {
    const normalized = normalizeAlertDefinition(
      candleAlert({ soundUpId: 'not-a-catalog-id' }),
    );
    expect(normalized?.kind).toBe('candle_sound');
    if (normalized?.kind === 'candle_sound') {
      expect(normalized.soundUpId).toBe('tone-01-lumen');
    }
  });
});
