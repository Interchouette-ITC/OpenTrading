// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeService } from './theme.service';
import { DisplaySettingsService } from './display-settings.service';
import { LocalStorageService } from './local-storage.service';
import {
  DEFAULT_DISPLAY_SETTINGS,
  DEFAULT_DARK_START,
  DEFAULT_LIGHT_START,
} from '../constants/first-load.defaults';
import { DISPLAY_SETTINGS_STORAGE_KEY } from '../constants/storage-keys';
import { resolveThemeFromSchedule } from './theme-schedule.util';

class InMemoryLocalStorageService {
  private readonly data = new Map<string, unknown>();

  get<T>(key: string, defaultValue: T): T {
    if (!this.data.has(key)) {
      return defaultValue;
    }
    return this.data.get(key) as T;
  }

  set(key: string, value: unknown): void {
    this.data.set(key, value);
  }

  remove(key: string): void {
    this.data.delete(key);
  }
}

function createServices(storage = new InMemoryLocalStorageService()) {
  TestBed.configureTestingModule({
    providers: [
      ThemeService,
      DisplaySettingsService,
      { provide: LocalStorageService, useValue: storage },
    ],
  });
  const theme = TestBed.inject(ThemeService);
  const display = TestBed.inject(DisplaySettingsService);
  theme.initialize();
  return { theme, display, storage };
}

describe('ThemeService', () => {
  beforeEach(() => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';
    document.documentElement.style.removeProperty('--app-section-header');
    document.documentElement.style.removeProperty(
      '--app-section-header-elevated',
    );
    document.documentElement.style.removeProperty('--app-section-header-hover');
    document.documentElement.style.removeProperty('--app-section-header-text');
    document.documentElement.style.removeProperty(
      '--app-section-header-elevated-text',
    );
    document.documentElement.style.removeProperty(
      '--app-section-header-hover-text',
    );
    document.documentElement.style.removeProperty('--app-surface');
    document.documentElement.style.removeProperty('--app-surface-elevated');
    document.documentElement.style.removeProperty('--app-surface-hover');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('defaults to auto theme on initialize', () => {
    const { theme, display } = createServices();
    const expected = resolveThemeFromSchedule(
      new Date(),
      DEFAULT_LIGHT_START,
      DEFAULT_DARK_START,
    );
    expect(display.themeMode()).toBe('auto');
    expect(theme.theme()).toBe(expected);
    expect(document.documentElement.dataset['theme']).toBe(expected);
  });

  it('restores persisted light theme', () => {
    const storage = new InMemoryLocalStorageService();
    storage.set(DISPLAY_SETTINGS_STORAGE_KEY, {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'light',
    });
    const { theme } = createServices(storage);
    expect(theme.theme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('toggleTheme switches manual mode between dark and light', () => {
    const storage = new InMemoryLocalStorageService();
    storage.set(DISPLAY_SETTINGS_STORAGE_KEY, {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'dark',
    });
    const { theme, display } = createServices(storage);
    theme.toggleTheme();
    expect(theme.theme()).toBe('light');
    expect(display.themeMode()).toBe('light');
    theme.toggleTheme();
    expect(theme.theme()).toBe('dark');
  });

  it('setThemeMode persists auto mode', () => {
    const storage = new InMemoryLocalStorageService();
    const { theme, display } = createServices(storage);
    theme.setThemeMode('auto');
    expect(display.themeMode()).toBe('auto');
    expect(storage.get(DISPLAY_SETTINGS_STORAGE_KEY, null)).toMatchObject({
      themeMode: 'auto',
    });
  });

  it('toggleTheme overrides auto with manual opposite theme', () => {
    const storage = new InMemoryLocalStorageService();
    storage.set(DISPLAY_SETTINGS_STORAGE_KEY, {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'auto',
      lightStart: '00:00',
      darkStart: '23:59',
    });
    const { theme, display } = createServices(storage);
    const before = theme.theme();
    theme.toggleTheme();
    expect(display.themeMode()).not.toBe('auto');
    expect(theme.theme()).toBe(before === 'dark' ? 'light' : 'dark');
  });

  it('setSchedule updates auto effective theme', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 6, 14, 12, 0, 0));

    const storage = new InMemoryLocalStorageService();
    storage.set(DISPLAY_SETTINGS_STORAGE_KEY, {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'auto',
      lightStart: '00:00',
      darkStart: '00:01',
    });
    const { theme, display } = createServices(storage);
    expect(theme.theme()).toBe('dark');
    theme.setSchedule('00:00', '23:59');
    expect(display.lightStart()).toBe('00:00');
    expect(display.darkStart()).toBe('23:59');
    expect(theme.theme()).toBe('light');
  });

  it('applies colorScheme and theme-color meta', () => {
    const storage = new InMemoryLocalStorageService();
    storage.set(DISPLAY_SETTINGS_STORAGE_KEY, {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'light',
    });
    let meta = document.querySelector('meta[name="theme-color"]');
    if (!meta) {
      meta = document.createElement('meta');
      meta.setAttribute('name', 'theme-color');
      document.head.appendChild(meta);
    }
    const { theme } = createServices(storage);
    TestBed.flushEffects();
    expect(theme.theme()).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
    expect(meta.getAttribute('content')).toBe('#ffffff');

    theme.setThemeMode('dark');
    TestBed.flushEffects();
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(meta.getAttribute('content')).toBe('#1e222d');
  });

  it('re-evaluates auto theme when scheduleNow advances across a boundary', () => {
    vi.useFakeTimers();
    const noon = new Date(2026, 6, 14, 12, 0, 0);
    vi.setSystemTime(noon);

    const storage = new InMemoryLocalStorageService();
    storage.set(DISPLAY_SETTINGS_STORAGE_KEY, {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'auto',
      lightStart: DEFAULT_LIGHT_START,
      darkStart: DEFAULT_DARK_START,
    });
    const { theme } = createServices(storage);
    TestBed.flushEffects();
    expect(theme.theme()).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');

    vi.setSystemTime(new Date(2026, 6, 14, 20, 0, 0));
    vi.advanceTimersByTime(60_000);
    TestBed.flushEffects();

    expect(theme.theme()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');
  });

  it('applies chrome surface overrides for the active theme', () => {
    const storage = new InMemoryLocalStorageService();
    storage.set(DISPLAY_SETTINGS_STORAGE_KEY, {
      ...DEFAULT_DISPLAY_SETTINGS,
      themeMode: 'dark',
      chromeColor: { dark: '#112233', light: '#abcdef' },
    });
    const { theme, display } = createServices(storage);
    TestBed.flushEffects();
    expect(
      document.documentElement.style.getPropertyValue('--app-section-header'),
    ).toBe('#112233');
    expect(
      document.documentElement.style.getPropertyValue('--app-surface'),
    ).toBe('');

    theme.setThemeMode('light');
    TestBed.flushEffects();
    expect(
      document.documentElement.style.getPropertyValue('--app-section-header'),
    ).toBe('#abcdef');

    display.setChromeColor('light', null);
    TestBed.flushEffects();
    expect(
      document.documentElement.style.getPropertyValue('--app-section-header'),
    ).toBe('');
  });
});
