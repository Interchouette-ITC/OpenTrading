// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';
import {
  PrecomputeConfig,
  defaultPrecomputeConfig,
  normalizePrecomputeConfig,
  chartTimeframeToInterval,
} from '../types/precompute-config.types';
import { PRECOMPUTE_CONFIG_STORAGE_KEY } from '../constants/storage-keys';

function isPrecomputeConfig(c: unknown): c is PrecomputeConfig {
  if (!c || typeof c !== 'object') return false;
  const o = c as Record<string, unknown>;
  if (!o['intervals'] || typeof o['intervals'] !== 'object') return false;
  const i = o['intervals'] as Record<string, unknown>;
  if (
    !Array.isArray(i['candles']) ||
    !Array.isArray(i['macd']) ||
    !Array.isArray(i['rsi']) ||
    !Array.isArray(i['mfi']) ||
    !Array.isArray(i['volume'])
  )
    return false;
  if (!o['blocks'] || typeof o['blocks'] !== 'object') return false;
  const b = o['blocks'] as Record<string, unknown>;
  return (
    typeof b['includePerformancePanel'] === 'boolean' &&
    typeof b['includeTrends'] === 'boolean' &&
    typeof b['includeFeedSnapshot'] === 'boolean'
  );
}

function isStoredPrecomputeConfig(c: unknown): c is PrecomputeConfig {
  if (!c || typeof c !== 'object') return false;
  const o = c as Record<string, unknown>;
  if (!o['intervals'] || typeof o['intervals'] !== 'object') return false;
  const i = o['intervals'] as Record<string, unknown>;
  return (
    Array.isArray(i['candles']) &&
    Array.isArray(i['macd']) &&
    Array.isArray(i['rsi']) &&
    Array.isArray(i['mfi']) &&
    Array.isArray(i['volume']) &&
    !!o['blocks'] &&
    typeof o['blocks'] === 'object'
  );
}

/** Loads and persists per-interval precompute config from localStorage. */
@Injectable({
  providedIn: 'root',
})
export class PrecomputeConfigService {
  private readonly configMapSignal = signal<Record<string, PrecomputeConfig>>(
    this.loadFromStorage(),
  );

  /** Config for the given chart timeframe (e.g. "240", "1D"). Uses interval string as storage key (e.g. "4h", "1d"). When no stored config, returns the minimal default; otherwise returns stored with normalized blocks. */
  getConfig(timeframe: string): PrecomputeConfig {
    const key = chartTimeframeToInterval(timeframe);
    const map = this.configMapSignal();
    const stored = key ? map[key] : undefined;
    if (stored && isPrecomputeConfig(stored)) return stored;
    return defaultPrecomputeConfig();
  }

  /** Saves config for the given chart timeframe. */
  setConfig(timeframe: string, config: PrecomputeConfig): void {
    const key = chartTimeframeToInterval(timeframe);
    if (!key) return;
    const map = { ...this.configMapSignal() };
    map[key] = normalizePrecomputeConfig(config);
    this.configMapSignal.set(map);
    this.saveToStorage(map);
  }

  private loadFromStorage(): Record<string, PrecomputeConfig> {
    try {
      const raw = localStorage.getItem(PRECOMPUTE_CONFIG_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return {};
      const result: Record<string, PrecomputeConfig> = {};
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof k === 'string' && isStoredPrecomputeConfig(v)) {
          result[k] = normalizePrecomputeConfig(v);
        }
      }
      return result;
    } catch {
      return {};
    }
  }

  private saveToStorage(map: Record<string, PrecomputeConfig>): void {
    try {
      localStorage.setItem(PRECOMPUTE_CONFIG_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // ignore
    }
  }
}
