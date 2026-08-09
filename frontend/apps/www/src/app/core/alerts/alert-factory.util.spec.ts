// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ALERT_SOUND_DOWN_ID,
  DEFAULT_ALERT_SOUND_FLAT_ID,
  DEFAULT_ALERT_SOUND_UP_ID,
} from '../constants/alert.constants';
import { PriceCandleMode } from '../types/center-chart.types';
import { buildCandleSoundAlertDraft } from './alert-factory.util';

describe('alert-factory.util', () => {
  it('assigns distinct default sounds for up, down, and flat', () => {
    const draft = buildCandleSoundAlertDraft({
      symbol: 'BTCUSDT',
      exchangeId: 1,
      interval: '3m',
      candleSource: PriceCandleMode.HeikinAshi,
    });

    expect(draft.soundUpId).toBe(DEFAULT_ALERT_SOUND_UP_ID);
    expect(draft.soundDownId).toBe(DEFAULT_ALERT_SOUND_DOWN_ID);
    expect(draft.soundFlatId).toBe(DEFAULT_ALERT_SOUND_FLAT_ID);
    expect(
      new Set([draft.soundUpId, draft.soundDownId, draft.soundFlatId]).size,
    ).toBe(3);
  });
});
