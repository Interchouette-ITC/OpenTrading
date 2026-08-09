// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export type AlertKind = 'candle_sound' | 'condition';

export type PriceCandleMode = 'candles' | 'heikinAshi' | 'renko';

export type MarketType = 'spot' | 'perpetual';

export interface AlertGroup {
  id: string;
  name: string;
  colorIndex: number;
}

export interface AlertPreferences {
  globalMute: boolean;
  globalVolume: number;
  pauseWhenHidden: boolean;
}

export interface IndicatorFilter {
  indicatorId: string;
  output: string;
  period?: number;
  op: string;
  value: number;
}

export interface AlertBase {
  id: string;
  kind: AlertKind;
  name: string;
  enabled: boolean;
  symbol: string;
  exchangeId: number;
  interval: string;
  candleSource: PriceCandleMode;
  marketType: MarketType;
  /** Milliseconds between repeat firings for the same alert. */
  cooldownMs: number;
  createdAt: string;
  updatedAt: string;
  lastFiredAt?: string;
  groupId?: string;
}

export interface CandleSoundAlert extends AlertBase {
  kind: 'candle_sound';
  soundUpId: string;
  soundDownId: string;
  playOnUp: boolean;
  playOnDown: boolean;
  playOnFlat: boolean;
  soundFlatId: string;
  volumeUp: number;
  volumeDown: number;
  volumeFlat: number;
  volumeReversal?: number;
  soundReversalId?: string;
  reversalPatterns?: string[];
  reversalOverridesDirection?: boolean;
  filters?: IndicatorFilter[];
}

export interface ConditionNotifySettings {
  soundId: string;
  ttsEnabled: boolean;
  ttsTemplate: string;
  voiceProfile: 'default' | 'male' | 'female';
}

export interface ConditionAlert extends AlertBase {
  kind: 'condition';
  logic: 'all' | 'any';
  conditions: unknown[];
  notify: ConditionNotifySettings;
  oneShot: boolean;
}

export type AlertDefinition = CandleSoundAlert | ConditionAlert;

export type AlertAudioSkipReason =
  | 'muted'
  | 'tab_hidden'
  | 'audio_locked'
  | 'missing_sound'
  | 'play_failed';

export interface AlertFiringPayload {
  direction?: 'up' | 'down' | 'flat';
  interval?: string;
  soundId?: string;
  close?: number;
  open?: number;
  filtersPassed?: boolean;
  reversalKind?: number;
  reversalPattern?: string;
  audioPlayed?: boolean;
  audioSkipReason?: AlertAudioSkipReason;
}

export interface AlertFiringRecord {
  id: string;
  alertId: string;
  firedAt: string;
  symbol: string;
  summary: string;
  payload?: AlertFiringPayload;
}

export interface AlertStoreData {
  version: 1;
  preferences: AlertPreferences;
  groups: AlertGroup[];
  alerts: AlertDefinition[];
  history: AlertFiringRecord[];
}

export interface AlertGroupRow {
  id: string;
  user_id: string;
  name: string;
  color_index: number;
  created_at: string;
}

export interface AlertPreferencesRow {
  user_id: string;
  global_mute: boolean;
  global_volume: number;
  pause_when_hidden: boolean;
  updated_at: string;
}

export interface AlertRow {
  id: string;
  user_id: string;
  group_id: string | null;
  kind: AlertKind;
  name: string;
  enabled: boolean;
  symbol: string;
  exchange_id: number;
  interval: string;
  candle_source: string;
  market_type: string;
  cooldown_ms: number;
  config: Record<string, unknown>;
  created_at: string;
  updated_at: string;
  last_fired_at: string | null;
}

export interface AlertFiringRow {
  id: string;
  user_id: string;
  alert_id: string;
  fired_at: string;
  symbol: string;
  summary: string;
  payload: Record<string, unknown> | null;
}
