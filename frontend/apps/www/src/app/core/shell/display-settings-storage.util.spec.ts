// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_DARK_START,
  DEFAULT_LIGHT_START,
} from '../constants/first-load.defaults';
import {
  normalizeDisplaySettings,
  resolveEffectiveTheme,
} from './display-settings-storage.util';

describe('normalizeDisplaySettings', () => {
  it('returns defaults for null or non-object input', () => {
    expect(normalizeDisplaySettings(null)).toEqual(DEFAULT_DISPLAY_SETTINGS);
    expect(normalizeDisplaySettings(undefined)).toEqual(
      DEFAULT_DISPLAY_SETTINGS,
    );
  });

  it('keeps valid themeMode and schedule times', () => {
    expect(
      normalizeDisplaySettings({
        themeMode: 'light',
        lightStart: '09:30',
        darkStart: '21:15',
        clockMode: 'local',
      }),
    ).toEqual({
      themeMode: 'light',
      lightStart: '09:30',
      darkStart: '21:15',
      clockMode: 'local',
    });
  });

  it('falls back to default HH:mm when schedule times are invalid', () => {
    expect(
      normalizeDisplaySettings({
        themeMode: 'auto',
        lightStart: '8:00',
        darkStart: '20:00:00',
        clockMode: 'utc',
      }),
    ).toEqual({
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'auto',
      lightStart: DEFAULT_LIGHT_START,
      darkStart: DEFAULT_DARK_START,
    });
  });

  it('falls back to auto when themeMode is unknown', () => {
    expect(
      normalizeDisplaySettings({
        themeMode: 'system' as unknown as 'auto',
        lightStart: '08:00',
        darkStart: '20:00',
        clockMode: 'utc',
      }).themeMode,
    ).toBe('auto');
  });

  it('keeps valid chromeColor hexes and drops invalid', () => {
    expect(
      normalizeDisplaySettings({
        ...DEFAULT_DISPLAY_SETTINGS,
        chromeColor: { dark: '#AABBCC', light: 'bad' },
      }),
    ).toEqual({
      ...DEFAULT_DISPLAY_SETTINGS,
      chromeColor: { dark: '#aabbcc' },
    });
    expect(
      normalizeDisplaySettings({
        ...DEFAULT_DISPLAY_SETTINGS,
        chromeColor: { dark: 'nope' },
      }),
    ).toEqual(DEFAULT_DISPLAY_SETTINGS);
  });
});

describe('resolveEffectiveTheme', () => {
  const noon = new Date(2026, 6, 14, 12, 0, 0);
  const night = new Date(2026, 6, 14, 21, 0, 0);

  it('follows schedule in auto mode', () => {
    const settings = {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'auto' as const,
    };
    expect(resolveEffectiveTheme(settings, noon)).toBe('light');
    expect(resolveEffectiveTheme(settings, night)).toBe('dark');
  });

  it('ignores schedule in manual dark mode', () => {
    expect(
      resolveEffectiveTheme(
        { ...DEFAULT_DISPLAY_SETTINGS, themeMode: 'dark' },
        noon,
      ),
    ).toBe('dark');
  });

  it('ignores schedule in manual light mode', () => {
    expect(
      resolveEffectiveTheme(
        { ...DEFAULT_DISPLAY_SETTINGS, themeMode: 'light' },
        night,
      ),
    ).toBe('light');
  });

  it('ignores clockMode when resolving auto schedule', () => {
    const settings = {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'auto' as const,
      clockMode: 'utc' as const,
    };
    expect(resolveEffectiveTheme(settings, noon)).toBe('light');
  });
});
