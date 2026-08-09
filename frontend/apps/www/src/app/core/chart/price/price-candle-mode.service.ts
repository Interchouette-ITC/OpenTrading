// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal } from '@angular/core';
import { LocalStorageService } from '../../shell/local-storage.service';
import {
  DEFAULT_PRICE_CANDLE_MODE,
  isPriceCandleMode,
  PriceCandleMode,
} from '../../types/center-chart.types';
import { PRICE_CANDLE_MODE_STORAGE_KEY } from '../../constants/storage-keys';

/** Per-section price candle mode map persisted in localStorage. */
@Injectable({
  providedIn: 'root',
})
export class PriceCandleModeService {
  private readonly storage = inject(LocalStorageService);
  private readonly modesSignal = signal<Record<string, PriceCandleMode>>(
    this.loadModes(),
  );

  readonly modes = this.modesSignal.asReadonly();

  /** Reloads modes from localStorage on cross-tab storage events. */
  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('storage', (event: StorageEvent) => {
      if (event.key !== PRICE_CANDLE_MODE_STORAGE_KEY) return;
      this.modesSignal.set(this.loadModes());
    });
  }

  /** Returns the mode for the section, or the default when unset. */
  getMode(sectionId: string): PriceCandleMode {
    return this.modesSignal()[sectionId] ?? DEFAULT_PRICE_CANDLE_MODE;
  }

  /** Sets the section mode and persists the map; ignores Renko. */
  setMode(sectionId: string, mode: PriceCandleMode): void {
    if (mode === PriceCandleMode.Renko) return;
    const next = { ...this.modesSignal(), [sectionId]: mode };
    this.modesSignal.set(next);
    this.storage.set(PRICE_CANDLE_MODE_STORAGE_KEY, next);
  }

  /** Removes the section entry from the persisted mode map. */
  removeSection(sectionId: string): void {
    const current = this.modesSignal();
    if (!(sectionId in current)) return;
    const rest = { ...current };
    delete rest[sectionId];
    this.modesSignal.set(rest);
    this.storage.set(PRICE_CANDLE_MODE_STORAGE_KEY, rest);
  }

  private loadModes(): Record<string, PriceCandleMode> {
    const raw = this.storage.get<Record<string, string>>(
      PRICE_CANDLE_MODE_STORAGE_KEY,
      {},
    );
    const out: Record<string, PriceCandleMode> = {};
    let coerced = false;
    for (const [id, value] of Object.entries(raw)) {
      const mode = this.parseMode(value);
      if (!mode) continue;
      if (mode === PriceCandleMode.Renko) {
        out[id] = DEFAULT_PRICE_CANDLE_MODE;
        coerced = true;
        continue;
      }
      out[id] = mode;
    }
    if (coerced) {
      this.storage.set(PRICE_CANDLE_MODE_STORAGE_KEY, out);
    }
    return out;
  }

  private parseMode(value: unknown): PriceCandleMode | null {
    return isPriceCandleMode(value) ? value : null;
  }
}
