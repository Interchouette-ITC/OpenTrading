// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  datePipeOffsetForTimeZone,
  formatTimeZoneHint,
  isValidIanaTimeZone,
  shortTimeZoneLabel,
} from './clock-timezone.util';

describe('clock-timezone.util', () => {
  it('validates IANA timezones', () => {
    expect(isValidIanaTimeZone('Europe/Paris')).toBe(true);
    expect(isValidIanaTimeZone('Not/A/Zone')).toBe(false);
  });

  it('formats timezone hints', () => {
    const hint = formatTimeZoneHint('UTC');
    expect(hint).toBe('UTC');
  });

  it('returns UTC offset for UTC zone', () => {
    expect(datePipeOffsetForTimeZone('UTC')).toBe('+0000');
  });

  it('returns short labels', () => {
    expect(shortTimeZoneLabel('UTC')).toBe('UTC');
  });
});
