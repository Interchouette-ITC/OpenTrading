// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  type AppTheme,
  type ClockDisplayMode,
  DEFAULT_DISPLAY_SETTINGS,
  type DisplaySettings,
  type ThemeMode,
} from '../constants/first-load.defaults';
import { DISPLAY_SETTINGS_STORAGE_KEY } from '../constants/storage-keys';
import { normalizeChromeColor } from './chrome-color.util';
import { resolveThemeFromSchedule } from './theme-schedule.util';
import { isValidIanaTimeZone } from './clock-timezone.util';

const HH_MM = /^\d{2}:\d{2}$/;

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'dark' || value === 'light' || value === 'auto';
}

function isClockMode(value: unknown): value is ClockDisplayMode {
  return value === 'utc' || value === 'local' || value === 'custom';
}

function normalizeHm(value: unknown, fallback: string): string {
  return typeof value === 'string' && HH_MM.test(value) ? value : fallback;
}

/** Normalizes a partial or unknown value into DisplaySettings. */
export function normalizeDisplaySettings(
  raw: Partial<DisplaySettings> | null | undefined,
): DisplaySettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DISPLAY_SETTINGS };
  }
  let clockMode = isClockMode(raw.clockMode)
    ? raw.clockMode
    : DEFAULT_DISPLAY_SETTINGS.clockMode;
  const clockTimeZone = normalizeClockTimeZone(raw.clockTimeZone, clockMode);
  if (clockMode === 'custom' && !clockTimeZone) {
    clockMode = 'local';
  }
  const chromeColor = normalizeChromeColor(raw.chromeColor);
  return {
    themeMode: isThemeMode(raw.themeMode)
      ? raw.themeMode
      : DEFAULT_DISPLAY_SETTINGS.themeMode,
    lightStart: normalizeHm(
      raw.lightStart,
      DEFAULT_DISPLAY_SETTINGS.lightStart,
    ),
    darkStart: normalizeHm(raw.darkStart, DEFAULT_DISPLAY_SETTINGS.darkStart),
    clockMode,
    ...(clockTimeZone ? { clockTimeZone } : {}),
    ...(chromeColor ? { chromeColor } : {}),
  };
}

function normalizeClockTimeZone(
  value: unknown,
  mode: unknown,
): string | undefined {
  if (mode !== 'custom') return undefined;
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || !isValidIanaTimeZone(trimmed)) return undefined;
  return trimmed;
}

/** Loads display settings from localStorage. */
export function loadDisplaySettingsFromStorage(
  getItem: (key: string) => string | null,
): DisplaySettings {
  const raw = getItem(DISPLAY_SETTINGS_STORAGE_KEY);
  if (raw == null) {
    return { ...DEFAULT_DISPLAY_SETTINGS };
  }
  try {
    return normalizeDisplaySettings(
      JSON.parse(raw) as Partial<DisplaySettings>,
    );
  } catch {
    return { ...DEFAULT_DISPLAY_SETTINGS };
  }
}

/** Resolves the document theme to apply at boot or runtime. */
export function resolveEffectiveTheme(
  settings: DisplaySettings,
  now: Date = new Date(),
): AppTheme {
  if (settings.themeMode === 'auto') {
    return resolveThemeFromSchedule(
      now,
      settings.lightStart,
      settings.darkStart,
    );
  }
  return settings.themeMode;
}
