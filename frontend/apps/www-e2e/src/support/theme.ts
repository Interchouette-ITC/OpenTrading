// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export const DISPLAY_SETTINGS_KEY = 'open-trading.ui.display-settings';
export const DEFAULT_LIGHT_START = '08:00';
export const DEFAULT_DARK_START = '20:00';

export type ThemeDisplaySettings = {
  themeMode: 'dark' | 'light' | 'auto';
  lightStart: string;
  darkStart: string;
  clockMode: 'utc' | 'local' | 'custom';
  chromeColor?: { dark?: string; light?: string };
};

export function clearThemeStorage(win: Window): void {
  win.localStorage.removeItem(DISPLAY_SETTINGS_KEY);
}

export function seedDisplaySettings(
  win: Window,
  settings: Partial<ThemeDisplaySettings>,
): void {
  win.localStorage.setItem(
    DISPLAY_SETTINGS_KEY,
    JSON.stringify({
      themeMode: 'auto',
      lightStart: DEFAULT_LIGHT_START,
      darkStart: DEFAULT_DARK_START,
      clockMode: 'utc',
      ...settings,
    }),
  );
}

/** Pins `Date` / `Date.now` to a fixed local wall-clock time for boot + Angular. */
export function stubLocalDate(
  win: Window,
  hours: number,
  minutes: number,
): void {
  const g = win as unknown as typeof globalThis;
  const RealDate = g.Date;
  const fixedMs = new RealDate(2026, 6, 14, hours, minutes, 0, 0).getTime();

  class MockDate extends RealDate {
    constructor(...args: unknown[]) {
      if (args.length === 0) {
        super(fixedMs);
      } else {
        super(...(args as ConstructorParameters<DateConstructor>));
      }
    }

    static override now(): number {
      return fixedMs;
    }
  }

  g.Date = MockDate as unknown as DateConstructor;
}

export function resolveThemeFromSchedule(
  now: Date,
  lightStart: string,
  darkStart: string,
): 'light' | 'dark' {
  const [lh, lm] = lightStart.split(':').map(Number);
  const [dh, dm] = darkStart.split(':').map(Number);
  const current = now.getHours() * 60 + now.getMinutes();
  const light = lh * 60 + lm;
  const dark = dh * 60 + dm;
  if (light === dark) return 'light';
  if (light < dark) {
    return current >= light && current < dark ? 'light' : 'dark';
  }
  return current >= dark && current < light ? 'dark' : 'light';
}
