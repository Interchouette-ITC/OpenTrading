// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  OHLC_CLOSE_SETTLE_MS,
  expectedFormingOpenTimeMs,
  msUntilOhlcCloseFetch,
  ohlcPollIntervalMsForInterval,
} from './alert-ohlc-poll.util';

describe('alert-ohlc-poll.util', () => {
  it('uses mid-bar period for short intervals', () => {
    expect(ohlcPollIntervalMsForInterval('1m')).toBe(20_000);
    expect(ohlcPollIntervalMsForInterval('1h')).toBe(60_000);
  });

  it('waits settle only when already on a bar boundary', () => {
    const onBoundary = Date.parse('2026-07-15T01:44:00.000Z');
    expect(msUntilOhlcCloseFetch('1m', onBoundary)).toBe(OHLC_CLOSE_SETTLE_MS);
  });

  it('waits remainder plus settle mid-bar', () => {
    const midBar = Date.parse('2026-07-15T01:44:20.000Z');
    expect(msUntilOhlcCloseFetch('1m', midBar)).toBe(
      40_000 + OHLC_CLOSE_SETTLE_MS,
    );
  });

  it('falls back for week interval', () => {
    expect(msUntilOhlcCloseFetch('1w', Date.now())).toBe(900_000);
  });

  it('aligns expected forming open time to the current bar', () => {
    const midBar = Date.parse('2026-07-15T01:44:20.000Z');
    expect(expectedFormingOpenTimeMs('1m', midBar)).toBe(
      Date.parse('2026-07-15T01:44:00.000Z'),
    );
    expect(expectedFormingOpenTimeMs('1w', midBar)).toBeNull();
  });
});
