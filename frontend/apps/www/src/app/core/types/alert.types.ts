// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Comparison operator for price and indicator alert conditions. */
export type AlertOperator =
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'crosses_above'
  | 'crosses_below'
  | 'eq';

/** AND / OR combinator for multi-condition alerts. */
export type AlertLogic = 'all' | 'any';

export type AlertKind = 'candle_sound' | 'condition';

/** Candle reversal families detected on bar close. */
export type ReversalPatternId = 'engulfing' | 'hammer' | 'doji';

/** Shared indicator filter row; used by candle_sound gates and condition alerts. */
export interface IndicatorFilter {
  indicatorId: string;
  output: string;
  period?: number;
  op: AlertOperator;
  value: number;
}

import type { MarketType } from '../market/market-type.util';
import type { PriceCandleMode } from './center-chart.types';

/** User-defined bucket for bulk enable/disable and filtering. */
export interface AlertGroup {
  id: string;
  name: string;
  /** Watchlist-style chip color index (0–4). */
  colorIndex: number;
}

/** Base fields for every persisted alert. */
export interface AlertBase {
  id: string;
  kind: AlertKind;
  name: string;
  enabled: boolean;
  symbol: string;
  exchangeId: number;
  /** Canonical API interval (e.g. 3m, 1h, 1d). */
  interval: string;
  /** Which candle series closes trigger this alert. */
  candleSource: PriceCandleMode;
  marketType: MarketType;
  /** Stored for a future time-based cooldown; not used by eval yet (bar dedupe only). */
  cooldownMs: number;
  createdAt: string;
  updatedAt: string;
  lastFiredAt?: string;
  groupId?: string;
}

/** Directional audio on candle close. */
export interface CandleSoundAlert extends AlertBase {
  kind: 'candle_sound';
  soundUpId: string;
  soundDownId: string;
  /** When false, bullish closes are tracked but silent. */
  playOnUp: boolean;
  /** When false, bearish closes are tracked but silent. */
  playOnDown: boolean;
  playOnFlat: boolean;
  soundFlatId: string;
  /** Playback volume per direction (0–1). */
  volumeUp: number;
  volumeDown: number;
  volumeFlat: number;
  volumeReversal?: number;
  soundReversalId?: string;
  reversalPatterns?: ReversalPatternId[];
  reversalOverridesDirection?: boolean;
  filters?: IndicatorFilter[];
}

export interface ConditionNotifySettings {
  soundId: string;
  ttsEnabled: boolean;
  ttsTemplate: string;
  voiceProfile: 'default' | 'male' | 'female';
}

/** Multi-factor condition alerts. */
export interface ConditionAlert extends AlertBase {
  kind: 'condition';
  logic: AlertLogic;
  conditions: AlertCondition[];
  notify: ConditionNotifySettings;
  oneShot: boolean;
}

export type AlertDefinition = CandleSoundAlert | ConditionAlert;

export type AlertCondition =
  | {
      type: 'price';
      field: 'close' | 'last' | 'high' | 'low';
      op: AlertOperator;
      value: number;
    }
  | {
      type: 'indicator';
      indicatorId: string;
      output: string;
      period?: number;
      op: AlertOperator;
      value: number;
    }
  | {
      type: 'price_vs_indicator';
      field: 'close';
      indicatorId: string;
      output: string;
      op: 'crosses_above' | 'crosses_below';
    }
  | { type: 'breakout'; direction: 'up' | 'down'; period: number }
  | { type: 'cipher_divergence'; kind: 'bullish' | 'bearish' }
  | { type: 'renko_brick'; direction: 'up' | 'down' }
  | {
      type: 'trendline';
      lineId: string;
      op: 'crosses_above' | 'crosses_below';
    }
  | {
      type: 'percent_change';
      windowBars: number;
      op: AlertOperator;
      value: number;
    };

export interface AlertPreferences {
  globalMute: boolean;
  /** Default volume for newly created alerts (0–1). */
  globalVolume: number;
  pauseWhenHidden: boolean;
}

export interface AlertFiringRecord {
  id: string;
  alertId: string;
  firedAt: string;
  symbol: string;
  summary: string;
  payload?: AlertFiringPayload;
}

/** Why alert audio did not play for a firing. */
export type AlertAudioSkipReason =
  | 'muted'
  | 'tab_hidden'
  | 'audio_locked'
  | 'missing_sound'
  | 'play_failed';

/** Structured fields stored on each firing for history UI. */
export interface AlertFiringPayload {
  direction?: 'up' | 'down' | 'flat';
  interval?: string;
  candleSource?: PriceCandleMode;
  soundId?: string;
  close?: number;
  open?: number;
  closedBarOpenTime?: number;
  formingBarOpenTime?: number;
  filtersPassed?: boolean;
  reversalKind?: number;
  reversalPattern?: ReversalPatternId;
  /** Whether the browser actually played the alert sound. */
  audioPlayed?: boolean;
  audioSkipReason?: AlertAudioSkipReason;
}

export interface AlertStoreData {
  version: 1;
  preferences: AlertPreferences;
  groups: AlertGroup[];
  alerts: AlertDefinition[];
  history: AlertFiringRecord[];
}
