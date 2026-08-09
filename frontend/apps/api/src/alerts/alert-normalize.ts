// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { AlertDefinition, PriceCandleMode } from './alert-types';

export const DEFAULT_ALERT_SOUND_ID = 'tone-01-lumen';
export const DEFAULT_ALERT_VOLUME = 0.75;
export const DEFAULT_MARKET_TYPE = 'spot';

const VALID_CANDLE_SOURCES = new Set<PriceCandleMode>([
  'candles',
  'heikinAshi',
  'renko',
]);

const VALID_SOUND_IDS = new Set([
  'tone-01-lumen',
  'tone-02-cobalt',
  'tone-03-prism',
  'tone-04-ember',
  'tone-05-flux',
  'tone-06-knell',
  'tone-07-pixel',
  'tone-08-haze',
  'tone-09-jolt',
  'tone-10-mirage',
  'tone-11-grove',
  'tone-12-quartz',
  'tone-13-duet',
  'tone-14-dash',
  'tone-15-harbor',
  'tone-16-stitch',
  'tone-17-solace',
  'tone-18-flourish',
  'tone-19-cascade',
  'tone-20-glade',
  'tone-21-breeze',
  'tone-22-orchard',
  'tone-23-dart',
  'tone-24-drift',
]);

/** Resolves a sound id to a catalog id, or the default when unknown. */
export function resolveAlertSoundId(soundId: string | undefined): string {
  const trimmed = (soundId ?? '').trim();
  if (!trimmed) return DEFAULT_ALERT_SOUND_ID;
  if (VALID_SOUND_IDS.has(trimmed)) return trimmed;
  return DEFAULT_ALERT_SOUND_ID;
}

/** Parses alert candle source. */
export function parseAlertCandleSource(value: unknown): PriceCandleMode | null {
  if (typeof value !== 'string') return null;
  return VALID_CANDLE_SOURCES.has(value as PriceCandleMode)
    ? (value as PriceCandleMode)
    : null;
}

/** Normalize market type. */
export function normalizeMarketType(value: unknown): 'spot' | 'perpetual' {
  const normalized = String(value ?? '')
    .trim()
    .toLowerCase();
  if (normalized === 'perpetual' || normalized === 'perp') {
    return 'perpetual';
  }
  return 'spot';
}

/** Snap alert volume. */
export function snapAlertVolume(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return DEFAULT_ALERT_VOLUME;
  const stepped = Math.round(n / 0.05) * 0.05;
  return Math.max(0, Math.min(1, stepped));
}

/** Candle sound volumes from config. */
export function candleSoundVolumesFromConfig(
  config: Record<string, unknown>,
  hasReversal: boolean,
): {
  volumeUp: number;
  volumeDown: number;
  volumeFlat: number;
  volumeReversal?: number;
} {
  const fallback = snapAlertVolume(config['volume'] ?? DEFAULT_ALERT_VOLUME);
  const volumes = {
    volumeUp: snapAlertVolume(config['volumeUp'] ?? fallback),
    volumeDown: snapAlertVolume(config['volumeDown'] ?? fallback),
    volumeFlat: snapAlertVolume(config['volumeFlat'] ?? fallback),
  };
  if (hasReversal) {
    return {
      ...volumes,
      volumeReversal: snapAlertVolume(config['volumeReversal'] ?? fallback),
    };
  }
  return volumes;
}

function normalizeCandleSoundVolumes(alert: {
  volumeUp?: number;
  volumeDown?: number;
  volumeFlat?: number;
  volumeReversal?: number;
  soundReversalId?: string;
}): {
  volumeUp: number;
  volumeDown: number;
  volumeFlat: number;
  volumeReversal?: number;
} {
  const fallback = DEFAULT_ALERT_VOLUME;
  const volumes = {
    volumeUp: snapAlertVolume(alert.volumeUp ?? fallback),
    volumeDown: snapAlertVolume(alert.volumeDown ?? fallback),
    volumeFlat: snapAlertVolume(alert.volumeFlat ?? fallback),
  };
  if (alert.soundReversalId) {
    return {
      ...volumes,
      volumeReversal: snapAlertVolume(alert.volumeReversal ?? fallback),
    };
  }
  return volumes;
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
      soundUpId: resolveAlertSoundId(alert.soundUpId),
      soundDownId: resolveAlertSoundId(alert.soundDownId),
      soundFlatId: resolveAlertSoundId(alert.soundFlatId),
      playOnUp: alert.playOnUp !== false,
      playOnDown: alert.playOnDown !== false,
      ...normalizeCandleSoundVolumes(alert),
      ...(alert.soundReversalId
        ? { soundReversalId: resolveAlertSoundId(alert.soundReversalId) }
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
      soundId: resolveAlertSoundId(alert.notify.soundId),
    },
  };
}
