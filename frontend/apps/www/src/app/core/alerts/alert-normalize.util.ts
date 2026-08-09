// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DEFAULT_ALERT_SOUND_ID } from '../constants/alert.constants';
import type { AlertDefinition } from '../types/alert.types';
import { resolveAlertSoundId } from './alert-sound-catalog.util';
import { parseAlertCandleSource } from './alert-candle-source.util';
import { normalizeCandleSoundVolumes } from './alert-volume.util';
import {
  DEFAULT_MARKET_TYPE,
  normalizeMarketType,
} from '../market/market-type.util';

function normalizeSoundId(soundId: string | undefined): string {
  return resolveAlertSoundId(soundId ?? DEFAULT_ALERT_SOUND_ID);
}

/** Normalizes a persisted alert; returns null when required fields are missing. */
export function normalizeAlertDefinition(
  alert: AlertDefinition,
): AlertDefinition | null {
  const marketType = normalizeMarketType(
    alert.marketType ?? DEFAULT_MARKET_TYPE,
  );
  if (alert.kind === 'candle_sound') {
    const candleSource = parseAlertCandleSource(alert.candleSource);
    if (!candleSource) {
      return null;
    }
    return {
      ...alert,
      marketType,
      candleSource,
      soundUpId: normalizeSoundId(alert.soundUpId),
      soundDownId: normalizeSoundId(alert.soundDownId),
      soundFlatId: normalizeSoundId(alert.soundFlatId),
      playOnUp: alert.playOnUp !== false,
      playOnDown: alert.playOnDown !== false,
      ...normalizeCandleSoundVolumes(alert),
      ...(alert.soundReversalId
        ? { soundReversalId: normalizeSoundId(alert.soundReversalId) }
        : {}),
      filters: alert.filters ?? [],
      reversalPatterns: alert.reversalPatterns ?? [],
      reversalOverridesDirection: alert.reversalOverridesDirection ?? true,
    };
  }

  return {
    ...alert,
    marketType,
    notify: {
      ...alert.notify,
      soundId: normalizeSoundId(alert.notify.soundId),
    },
  };
}
