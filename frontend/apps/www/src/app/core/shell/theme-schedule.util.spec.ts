// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { resolveThemeFromSchedule } from './theme-schedule.util';

describe('resolveThemeFromSchedule', () => {
  const localDate = (hours: number, minutes: number) =>
    new Date(2026, 6, 14, hours, minutes, 0);

  it('returns light between lightStart and darkStart on same day', () => {
    expect(resolveThemeFromSchedule(localDate(12, 0), '06:00', '18:00')).toBe(
      'light',
    );
    expect(resolveThemeFromSchedule(localDate(5, 59), '06:00', '18:00')).toBe(
      'dark',
    );
    expect(resolveThemeFromSchedule(localDate(18, 0), '06:00', '18:00')).toBe(
      'dark',
    );
  });

  it('uses inclusive lightStart and exclusive darkStart for default 08:00–20:00', () => {
    expect(resolveThemeFromSchedule(localDate(7, 59), '08:00', '20:00')).toBe(
      'dark',
    );
    expect(resolveThemeFromSchedule(localDate(8, 0), '08:00', '20:00')).toBe(
      'light',
    );
    expect(resolveThemeFromSchedule(localDate(12, 0), '08:00', '20:00')).toBe(
      'light',
    );
    expect(resolveThemeFromSchedule(localDate(19, 59), '08:00', '20:00')).toBe(
      'light',
    );
    expect(resolveThemeFromSchedule(localDate(20, 0), '08:00', '20:00')).toBe(
      'dark',
    );
    expect(resolveThemeFromSchedule(localDate(21, 0), '08:00', '20:00')).toBe(
      'dark',
    );
  });

  it('returns dark overnight when lightStart is after darkStart', () => {
    expect(resolveThemeFromSchedule(localDate(12, 0), '18:00', '06:00')).toBe(
      'dark',
    );
    expect(resolveThemeFromSchedule(localDate(20, 0), '18:00', '06:00')).toBe(
      'light',
    );
    expect(resolveThemeFromSchedule(localDate(3, 0), '18:00', '06:00')).toBe(
      'light',
    );
  });

  it('returns light when boundaries are equal (schedule disabled)', () => {
    expect(resolveThemeFromSchedule(localDate(12, 0), '06:00', '06:00')).toBe(
      'light',
    );
  });
});
