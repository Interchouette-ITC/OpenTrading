// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  allPanesAligned,
  assertAllPanesAligned,
  assertPaneVisiblePeriodsAligned,
  paneVisiblePeriodsAligned,
  visibleTimeRangesEqual,
  type VisibleTimeRange,
} from './index';

/**
 * Frozen contract: every pane (Price Candles/AH, Pattern, indicators)
 * shares one visible UTC period and one logical window after settle.
 */
describe('shared chart visible period', () => {
  it('treats matching UTC windows as the same period', () => {
    const candles: VisibleTimeRange = {
      from: 1_500_000_000,
      to: 1_780_000_000,
    };
    const pattern: VisibleTimeRange = { ...candles };
    const heikinAshi: VisibleTimeRange = { ...candles };
    expect(visibleTimeRangesEqual(candles, pattern)).toBe(true);
    expect(visibleTimeRangesEqual(pattern, heikinAshi)).toBe(true);
  });

  it('rejects divergent periods', () => {
    const pattern: VisibleTimeRange = {
      from: 1_500_000_000,
      to: 1_780_000_000,
    };
    const drifted: VisibleTimeRange = {
      from: 1_500_000_000,
      to: 1_780_086_400,
    };
    expect(visibleTimeRangesEqual(pattern, drifted)).toBe(false);
  });

  it('accepts historical monthly windows below 2024 (no synthetic-key floor)', () => {
    const monthly: VisibleTimeRange = {
      from: 1_501_545_600,
      to: 1_782_864_000,
    };
    expect(monthly.from).toBeLessThan(1_700_000_000);
    expect(visibleTimeRangesEqual(monthly, { ...monthly })).toBe(true);
  });

  it('aligns Price / Pattern / indicator pane periods together', () => {
    const shared: VisibleTimeRange = {
      from: 1_700_000_000,
      to: 1_710_000_000,
    };
    const panePeriods = new Map<string, VisibleTimeRange | null>([
      ['0::price', shared],
      ['5::price', { ...shared }],
      ['1::rsi', { ...shared }],
      ['2::macd', { ...shared }],
    ]);
    expect(paneVisiblePeriodsAligned(panePeriods)).toBe(true);
    expect(() => assertPaneVisiblePeriodsAligned(panePeriods)).not.toThrow();
  });

  it('rejects when one pane period drifts', () => {
    const shared: VisibleTimeRange = {
      from: 1_700_000_000,
      to: 1_710_000_000,
    };
    const panePeriods = new Map<string, VisibleTimeRange | null>([
      ['0::price', shared],
      ['5::price', { from: shared.from, to: shared.to + 86_400 }],
    ]);
    expect(paneVisiblePeriodsAligned(panePeriods)).toBe(false);
    expect(() => assertPaneVisiblePeriodsAligned(panePeriods)).toThrow(
      /period diverged/,
    );
  });

  it('aligns logical ranges across Price Candles/AH and Pattern panes', () => {
    const logical = { from: 100, to: 210 };
    const paneRanges = new Map([
      ['0::price', logical],
      ['5::price', { ...logical }],
      ['1::volume', { ...logical }],
    ]);
    expect(allPanesAligned(paneRanges)).toBe(true);
    expect(() => assertAllPanesAligned(paneRanges)).not.toThrow();
  });

  it('rejects logical misalignment between Price and Pattern', () => {
    const paneRanges = new Map([
      ['0::price', { from: 100, to: 210 }],
      ['5::price', { from: 100, to: 211 }],
    ]);
    expect(allPanesAligned(paneRanges)).toBe(false);
    expect(() => assertAllPanesAligned(paneRanges)).toThrow(/misaligned/);
  });
});
