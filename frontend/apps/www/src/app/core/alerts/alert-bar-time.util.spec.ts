// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  apiIntervalDurationMs,
  firingLatencyAfterBarCloseMs,
  formatBarFireMeta,
  formatFireLatencyLabel,
} from './alert-bar-time.util';

describe('alert-bar-time.util', () => {
  it('parses common API intervals', () => {
    expect(apiIntervalDurationMs('1m')).toBe(60_000);
    expect(apiIntervalDurationMs('4h')).toBe(14_400_000);
  });

  it('computes latency after bar close', () => {
    const openTime = Date.parse('2026-07-15T01:44:00.000Z');
    const firedAt = new Date(openTime + 60_000 + 800).toISOString();
    const latency = firingLatencyAfterBarCloseMs(firedAt, openTime, '1m');
    expect(latency).toBe(800);
    expect(formatFireLatencyLabel(latency)).toBe('fired +0.8s');
  });

  it('formats bar fire meta', () => {
    const openTime = Date.parse('2026-07-15T01:44:00.000Z');
    const firedAt = new Date(openTime + 60_000 + 500).toISOString();
    const meta = formatBarFireMeta(openTime, firedAt, '1m');
    expect(meta).toContain('Bar');
    expect(meta).toContain('fired +0.5s');
  });
});
