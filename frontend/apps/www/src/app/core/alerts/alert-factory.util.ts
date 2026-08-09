// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  DEFAULT_ALERT_COOLDOWN_MS,
  DEFAULT_ALERT_CANDLE_SOURCE,
  DEFAULT_ALERT_SOUND_DOWN_ID,
  DEFAULT_ALERT_SOUND_FLAT_ID,
  DEFAULT_ALERT_SOUND_REVERSAL_ID,
  DEFAULT_ALERT_SOUND_UP_ID,
  DEFAULT_ALERT_VOLUME,
} from '../constants/alert.constants';
import type {
  CandleSoundAlert,
  IndicatorFilter,
  ReversalPatternId,
} from '../types/alert.types';
import {
  DEFAULT_MARKET_TYPE,
  normalizeMarketType,
  type MarketType,
} from '../market/market-type.util';
import { parseAlertCandleSource } from './alert-candle-source.util';
import { snapAlertVolume } from './alert-volume.util';
import type { PriceCandleMode } from '../types/center-chart.types';

export interface CandleSoundAlertDraftInput {
  symbol: string;
  exchangeId: number;
  interval: string;
  marketType?: MarketType | string | null;
  candleSource?: PriceCandleMode;
  name?: string;
  soundUpId?: string;
  soundDownId?: string;
  soundFlatId?: string;
  playOnUp?: boolean;
  playOnDown?: boolean;
  playOnFlat?: boolean;
  volumeUp?: number;
  volumeDown?: number;
  volumeFlat?: number;
  volumeReversal?: number;
  cooldownMs?: number;
  enabled?: boolean;
  filters?: IndicatorFilter[];
  soundReversalId?: string;
  reversalPatterns?: ReversalPatternId[];
  reversalOverridesDirection?: boolean;
  groupId?: string;
}

/** Builds a new candle-sound alert payload ready for `AlertStoreService.create`. */
export function buildCandleSoundAlertDraft(
  input: CandleSoundAlertDraftInput,
): Omit<CandleSoundAlert, 'id' | 'createdAt' | 'updatedAt'> {
  const symbol = input.symbol.trim();
  const interval = input.interval.trim();
  const marketType = normalizeMarketType(
    input.marketType ?? DEFAULT_MARKET_TYPE,
  );
  const name =
    input.name?.trim() ||
    (symbol && interval ? `${symbol} ${interval}` : 'New alert');

  const reversalPatterns = input.reversalPatterns ?? [];
  const hasReversal =
    reversalPatterns.length > 0 && Boolean(input.soundReversalId);
  const defaultVolume = snapAlertVolume(
    input.volumeUp ?? input.volumeDown ?? DEFAULT_ALERT_VOLUME,
  );

  return {
    kind: 'candle_sound',
    name,
    enabled: input.enabled ?? true,
    symbol,
    exchangeId: input.exchangeId,
    interval,
    marketType,
    candleSource:
      parseAlertCandleSource(input.candleSource) ?? DEFAULT_ALERT_CANDLE_SOURCE,
    soundUpId: input.soundUpId ?? DEFAULT_ALERT_SOUND_UP_ID,
    soundDownId: input.soundDownId ?? DEFAULT_ALERT_SOUND_DOWN_ID,
    soundFlatId: input.soundFlatId ?? DEFAULT_ALERT_SOUND_FLAT_ID,
    playOnUp: input.playOnUp ?? true,
    playOnDown: input.playOnDown ?? true,
    playOnFlat: input.playOnFlat ?? false,
    volumeUp: snapAlertVolume(input.volumeUp ?? defaultVolume),
    volumeDown: snapAlertVolume(input.volumeDown ?? defaultVolume),
    volumeFlat: snapAlertVolume(input.volumeFlat ?? defaultVolume),
    // TODO: enforce cooldownMs in eval when time-based throttling is implemented.
    cooldownMs: input.cooldownMs ?? DEFAULT_ALERT_COOLDOWN_MS,
    filters: input.filters ?? [],
    ...(input.groupId ? { groupId: input.groupId } : {}),
    ...(hasReversal
      ? {
          soundReversalId:
            input.soundReversalId ?? DEFAULT_ALERT_SOUND_REVERSAL_ID,
          volumeReversal: snapAlertVolume(
            input.volumeReversal ?? defaultVolume,
          ),
          reversalPatterns,
          reversalOverridesDirection: input.reversalOverridesDirection ?? true,
        }
      : {}),
  };
}

/** Default candle sound name. */
export function defaultCandleSoundName(
  symbol: string,
  interval: string,
): string {
  return `${symbol.trim()} ${interval.trim()} candle`;
}
