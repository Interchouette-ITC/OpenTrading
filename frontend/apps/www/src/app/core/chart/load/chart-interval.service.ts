// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, NgZone, signal, computed } from '@angular/core';
import { LocalStorageService } from '../../shell/local-storage.service';
import { toolbarValueToApiInterval } from '../../types/timeframe.types';

import { CHART_INTERVAL_STORAGE_KEY } from '../../constants/storage-keys';

const VALID_INTERVALS = new Set([
  '1',
  '3',
  '5',
  '15',
  '30',
  '60',
  '120',
  '240',
  '480',
  '720',
  '1D',
  '1W',
  '1M',
  '3M',
]);

/**
 * Global chart interval (timeframe) for the center-sections OHLC.
 * Persisted to localStorage; restored on load.
 */
@Injectable({
  providedIn: 'root',
})
export class ChartIntervalService {
  private readonly storage = inject(LocalStorageService);
  private readonly ngZone = inject(NgZone);
  private readonly intervalSignal = signal<string>(this.readStoredInterval());

  readonly interval = this.intervalSignal.asReadonly();

  /** API-ready interval for getOhlc (e.g. 1d, 4h, 15m). */
  readonly apiInterval = computed(() =>
    toolbarValueToApiInterval(this.intervalSignal()),
  );

  /** Syncs interval from cross-tab localStorage changes. */
  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === CHART_INTERVAL_STORAGE_KEY) {
          const next = parseStoredInterval(event.newValue);
          this.ngZone.run(() => this.intervalSignal.set(next));
        }
      });
    }
  }

  private readStoredInterval(): string {
    const raw = this.storage.get<string | null>(
      CHART_INTERVAL_STORAGE_KEY,
      null,
    );
    return typeof raw === 'string' && VALID_INTERVALS.has(raw) ? raw : '1D';
  }

  /** Validates, sets, and persists the toolbar interval value. */
  setInterval(value: string): void {
    if (!VALID_INTERVALS.has(value)) return;
    this.intervalSignal.set(value);
    this.storage.set(CHART_INTERVAL_STORAGE_KEY, value);
  }
}

/** Parses localStorage value (JSON string from LocalStorageService) to interval value. */
function parseStoredInterval(raw: string | null): string {
  if (raw == null) return '1D';
  try {
    const value = JSON.parse(raw) as unknown;
    if (typeof value === 'string' && VALID_INTERVALS.has(value)) return value;
  } catch {
    if (typeof raw === 'string' && VALID_INTERVALS.has(raw)) return raw;
  }
  return '1D';
}
