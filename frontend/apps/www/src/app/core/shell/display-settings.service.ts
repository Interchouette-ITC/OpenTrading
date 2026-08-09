// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, NgZone, computed, inject, signal } from '@angular/core';
import {
  DEFAULT_DISPLAY_SETTINGS,
  type AppTheme,
  type DisplaySettings,
} from '../constants/first-load.defaults';
import { DISPLAY_SETTINGS_STORAGE_KEY } from '../constants/storage-keys';
import { normalizeChromeHex } from './chrome-color.util';
import { normalizeDisplaySettings } from './display-settings-storage.util';
import { LocalStorageService } from './local-storage.service';

/** Persists display settings: theme mode, schedule, clock, and chrome colors. */
@Injectable({
  providedIn: 'root',
})
export class DisplaySettingsService {
  private readonly storage = inject(LocalStorageService);
  private readonly ngZone = inject(NgZone);
  private readonly settingsSignal = signal<DisplaySettings>(
    this.readSettings(),
  );

  readonly settings = this.settingsSignal.asReadonly();
  readonly themeMode = computed(() => this.settingsSignal().themeMode);
  readonly clockMode = computed(() => this.settingsSignal().clockMode);
  readonly clockTimeZone = computed(() => this.settingsSignal().clockTimeZone);
  readonly lightStart = computed(() => this.settingsSignal().lightStart);
  readonly darkStart = computed(() => this.settingsSignal().darkStart);
  readonly chromeColor = computed(() => this.settingsSignal().chromeColor);

  /** Subscribes to cross-tab `storage` events for display settings. */
  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === DISPLAY_SETTINGS_STORAGE_KEY) {
          this.ngZone.run(() => this.applyFromRaw(event.newValue, false));
        }
      });
    }
  }

  /** Loads settings from storage into the signal and persists normalized values. */
  initialize(): void {
    const settings = this.readSettings();
    this.settingsSignal.set(settings);
    this.persist(settings);
  }

  /** Merges a patch into current settings and persists. */
  updateSettings(patch: Partial<DisplaySettings>): void {
    const next = normalizeDisplaySettings({
      ...this.settingsSignal(),
      ...patch,
    });
    this.settingsSignal.set(next);
    this.persist(next);
  }

  /** Toggles clockMode between `utc` and `local`. */
  toggleClockMode(): void {
    const mode = this.settingsSignal().clockMode;
    this.updateSettings({ clockMode: mode === 'utc' ? 'local' : 'utc' });
  }

  /** Sets or clears the chrome base hex for one AppTheme. */
  setChromeColor(theme: AppTheme, hex: string | null): void {
    const current = { ...(this.settingsSignal().chromeColor ?? {}) };
    const normalized = hex == null ? undefined : normalizeChromeHex(hex);
    if (normalized) {
      current[theme] = normalized;
    } else {
      delete current[theme];
    }
    const next =
      current.dark || current.light
        ? {
            ...(current.dark ? { dark: current.dark } : {}),
            ...(current.light ? { light: current.light } : {}),
          }
        : undefined;
    const merged = { ...this.settingsSignal() };
    if (next) {
      merged.chromeColor = next;
    } else {
      delete merged.chromeColor;
    }
    const normalizedSettings = normalizeDisplaySettings(merged);
    this.settingsSignal.set(normalizedSettings);
    this.persist(normalizedSettings);
  }

  private readSettings(): DisplaySettings {
    const stored = this.storage.get<Partial<DisplaySettings> | null>(
      DISPLAY_SETTINGS_STORAGE_KEY,
      null,
    );
    if (stored != null && typeof stored === 'object') {
      return normalizeDisplaySettings(stored);
    }
    return { ...DEFAULT_DISPLAY_SETTINGS };
  }

  private applyFromRaw(raw: string | null, persist: boolean): void {
    if (raw == null) {
      const settings = this.readSettings();
      this.settingsSignal.set(settings);
      return;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<DisplaySettings>;
      const next = normalizeDisplaySettings(parsed);
      this.settingsSignal.set(next);
      if (persist) {
        this.persist(next);
      }
    } catch {
      this.settingsSignal.set(this.readSettings());
    }
  }

  private persist(settings: DisplaySettings): void {
    this.storage.set(DISPLAY_SETTINGS_STORAGE_KEY, settings);
  }
}
