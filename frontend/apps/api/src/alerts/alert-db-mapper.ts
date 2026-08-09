// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type {
  AlertDefinition,
  AlertFiringRecord,
  AlertFiringRow,
  AlertGroup,
  AlertGroupRow,
  AlertPreferences,
  AlertPreferencesRow,
  AlertRow,
  CandleSoundAlert,
  ConditionAlert,
} from './alert-types';
import {
  candleSoundVolumesFromConfig,
  DEFAULT_ALERT_SOUND_ID,
  normalizeAlertDefinition,
  parseAlertCandleSource,
} from './alert-normalize';

/** Row to alert group. */
export function rowToAlertGroup(row: AlertGroupRow): AlertGroup {
  return {
    id: row.id,
    name: row.name,
    colorIndex: row.color_index,
  };
}

/** Row to alert preferences. */
export function rowToAlertPreferences(
  row: AlertPreferencesRow | null,
): AlertPreferences {
  if (!row) {
    return {
      globalMute: false,
      globalVolume: 0.75,
      pauseWhenHidden: false,
    };
  }
  return {
    globalMute: row.global_mute,
    globalVolume: row.global_volume,
    pauseWhenHidden: row.pause_when_hidden,
  };
}

/** Preferences to row. */
export function preferencesToRow(
  userId: string,
  prefs: AlertPreferences,
): AlertPreferencesRow {
  return {
    user_id: userId,
    global_mute: prefs.globalMute,
    global_volume: prefs.globalVolume,
    pause_when_hidden: prefs.pauseWhenHidden,
    updated_at: new Date().toISOString(),
  };
}

function candleSoundConfig(alert: CandleSoundAlert): Record<string, unknown> {
  const hasReversal = Boolean(alert.soundReversalId);
  return {
    soundUpId: alert.soundUpId,
    soundDownId: alert.soundDownId,
    playOnUp: alert.playOnUp,
    playOnDown: alert.playOnDown,
    playOnFlat: alert.playOnFlat,
    soundFlatId: alert.soundFlatId,
    volumeUp: alert.volumeUp,
    volumeDown: alert.volumeDown,
    volumeFlat: alert.volumeFlat,
    ...(hasReversal ? { volumeReversal: alert.volumeReversal } : {}),
    ...(alert.soundReversalId
      ? { soundReversalId: alert.soundReversalId }
      : {}),
    ...(alert.reversalPatterns?.length
      ? { reversalPatterns: alert.reversalPatterns }
      : {}),
    ...(alert.reversalOverridesDirection !== undefined
      ? { reversalOverridesDirection: alert.reversalOverridesDirection }
      : {}),
    ...(alert.filters?.length ? { filters: alert.filters } : {}),
  };
}

function conditionConfig(alert: ConditionAlert): Record<string, unknown> {
  return {
    logic: alert.logic,
    conditions: alert.conditions,
    notify: alert.notify,
    oneShot: alert.oneShot,
  };
}

/** Alert definition to row. */
export function alertDefinitionToRow(
  alert: AlertDefinition,
  userId: string,
): AlertRow {
  const config =
    alert.kind === 'candle_sound'
      ? candleSoundConfig(alert)
      : conditionConfig(alert);
  return {
    id: alert.id,
    user_id: userId,
    group_id: alert.groupId ?? null,
    kind: alert.kind,
    name: alert.name,
    enabled: alert.enabled,
    symbol: alert.symbol.toUpperCase(),
    exchange_id: alert.exchangeId,
    interval: alert.interval,
    candle_source: alert.candleSource,
    market_type: alert.marketType,
    cooldown_ms: alert.cooldownMs,
    config,
    created_at: alert.createdAt,
    updated_at: alert.updatedAt,
    last_fired_at: alert.lastFiredAt ?? null,
  };
}

function mergeConfigIntoAlert(row: AlertRow): AlertDefinition | null {
  const config = row.config ?? {};
  const candleSource = parseAlertCandleSource(row.candle_source);
  if (!candleSource) {
    return null;
  }
  const base = {
    id: row.id,
    kind: row.kind,
    name: row.name,
    enabled: row.enabled,
    symbol: row.symbol,
    exchangeId: Number(row.exchange_id),
    interval: row.interval,
    candleSource,
    marketType: row.market_type as CandleSoundAlert['marketType'],
    cooldownMs: row.cooldown_ms,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    ...(row.last_fired_at ? { lastFiredAt: row.last_fired_at } : {}),
    ...(row.group_id ? { groupId: row.group_id } : {}),
  };

  if (row.kind === 'candle_sound') {
    const soundReversalId = config['soundReversalId']
      ? String(config['soundReversalId'])
      : undefined;
    const hasReversal = Boolean(soundReversalId);
    const alert: CandleSoundAlert = {
      ...base,
      kind: 'candle_sound',
      soundUpId: String(config['soundUpId'] ?? ''),
      soundDownId: String(config['soundDownId'] ?? ''),
      playOnUp: config['playOnUp'] !== false,
      playOnDown: config['playOnDown'] !== false,
      playOnFlat: Boolean(config['playOnFlat']),
      soundFlatId: String(config['soundFlatId'] ?? ''),
      ...candleSoundVolumesFromConfig(config, hasReversal),
      ...(soundReversalId ? { soundReversalId } : {}),
      ...(Array.isArray(config['reversalPatterns'])
        ? {
            reversalPatterns: config['reversalPatterns'] as string[],
          }
        : {}),
      ...(config['reversalOverridesDirection'] !== undefined
        ? {
            reversalOverridesDirection: Boolean(
              config['reversalOverridesDirection'],
            ),
          }
        : {}),
      ...(Array.isArray(config['filters'])
        ? { filters: config['filters'] as CandleSoundAlert['filters'] }
        : {}),
    };
    return normalizeAlertDefinition(alert);
  }

  const alert: ConditionAlert = {
    ...base,
    kind: 'condition',
    logic: (config['logic'] as ConditionAlert['logic']) ?? 'all',
    conditions: Array.isArray(config['conditions']) ? config['conditions'] : [],
    notify: (config['notify'] as ConditionAlert['notify']) ?? {
      soundId: DEFAULT_ALERT_SOUND_ID,
      ttsEnabled: false,
      ttsTemplate: '',
      voiceProfile: 'default',
    },
    oneShot: Boolean(config['oneShot']),
  };
  return normalizeAlertDefinition(alert);
}

/** Row to alert definition. */
export function rowToAlertDefinition(row: AlertRow): AlertDefinition | null {
  return mergeConfigIntoAlert(row);
}

/** Row to alert firing. */
export function rowToAlertFiring(row: AlertFiringRow): AlertFiringRecord {
  return {
    id: row.id,
    alertId: row.alert_id,
    firedAt: row.fired_at,
    symbol: row.symbol,
    summary: row.summary,
    ...(row.payload
      ? { payload: row.payload as AlertFiringRecord['payload'] }
      : {}),
  };
}
