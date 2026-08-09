// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  alertDefinitionToRow,
  rowToAlertDefinition,
  rowToAlertFiring,
  rowToAlertGroup,
} from './alert-db-mapper';
import type { AlertRow, CandleSoundAlert } from './alert-types';

const sampleAlert: CandleSoundAlert = {
  id: 'alert-1',
  kind: 'candle_sound',
  name: 'BTC 3m',
  enabled: true,
  symbol: 'BTCUSDT',
  exchangeId: 1,
  interval: '3m',
  candleSource: 'candles',
  marketType: 'spot',
  cooldownMs: 1000,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  groupId: 'group-1',
  soundUpId: 'tone-01-lumen',
  soundDownId: 'tone-02-cobalt',
  playOnUp: true,
  playOnDown: true,
  playOnFlat: true,
  soundFlatId: 'tone-03-prism',
  volumeUp: 0.5,
  volumeDown: 0.5,
  volumeFlat: 0.5,
  filters: [],
};

describe('alert-db-mapper', () => {
  it('round-trips candle_sound alerts through row mapping', () => {
    const row = alertDefinitionToRow(sampleAlert, 'user-1');
    expect(row.user_id).toBe('user-1');
    expect(row.candle_source).toBe('candles');
    expect(row.config['soundUpId']).toBe('tone-01-lumen');

    const restored = rowToAlertDefinition(row);
    expect(restored?.id).toBe(sampleAlert.id);
    if (restored?.kind === 'candle_sound') {
      expect(restored.soundUpId).toBe('tone-01-lumen');
      expect(restored.volumeUp).toBe(0.5);
      expect(restored.volumeDown).toBe(0.5);
      expect(restored.volumeFlat).toBe(0.5);
    }
  });

  it('drops alerts with invalid candle_source on read', () => {
    const row: AlertRow = {
      ...alertDefinitionToRow(sampleAlert, 'user-1'),
      candle_source: 'invalid',
    };
    expect(rowToAlertDefinition(row)).toBeNull();
  });

  it('maps alert group rows', () => {
    expect(
      rowToAlertGroup({
        id: 'g1',
        user_id: 'u1',
        name: 'Scalp',
        color_index: 2,
        created_at: '2026-01-01T00:00:00.000Z',
      }),
    ).toEqual({ id: 'g1', name: 'Scalp', colorIndex: 2 });
  });

  it('maps firing rows', () => {
    expect(
      rowToAlertFiring({
        id: 'f1',
        user_id: 'u1',
        alert_id: 'a1',
        fired_at: '2026-01-01T00:00:00.000Z',
        symbol: 'BTCUSDT',
        summary: 'closed up',
        payload: { direction: 'up' },
      }).alertId,
    ).toBe('a1');
  });
});
