// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { parseNumericPrice } from '../market/numeric-price.util';
import {
  buildPlanEntryZone,
  buildPlanLevelOverlays,
  isPlanDirectionBearish,
  isPlanDirectionBullish,
  parsePlanPriceNumbers,
} from './trading-plan-price.util';

describe('parseNumericPrice', () => {
  it('parses numbers and normalized strings', () => {
    expect(parseNumericPrice(312.5)).toBe(312.5);
    expect(parseNumericPrice('$67,500')).toBe(67500);
    expect(parseNumericPrice(' 95 ')).toBe(95);
  });

  it('returns null for invalid values', () => {
    expect(parseNumericPrice('')).toBeNull();
    expect(parseNumericPrice('n/a')).toBeNull();
    expect(parseNumericPrice(null)).toBeNull();
  });
});

describe('parsePlanPriceNumbers', () => {
  it('parses finance-style entry range', () => {
    expect(parsePlanPriceNumbers('$67,500 - $68,500')).toEqual([67500, 68500]);
  });

  it('parses invalidation with qualifier prefix', () => {
    expect(parsePlanPriceNumbers('Below $66,500')).toEqual([66500]);
  });

  it('parses target strings with currency suffix', () => {
    expect(parsePlanPriceNumbers('$70,200')).toEqual([70200]);
    expect(parsePlanPriceNumbers('312 USDT')).toEqual([312]);
  });

  it('parses prices without thousands separators', () => {
    expect(parsePlanPriceNumbers('$62800 - $62900')).toEqual([62800, 62900]);
    expect(parsePlanPriceNumbers('$63150')).toEqual([63150]);
    expect(parsePlanPriceNumbers('Below $62300')).toEqual([62300]);
  });

  it('returns empty for blank input', () => {
    expect(parsePlanPriceNumbers('')).toEqual([]);
    expect(parsePlanPriceNumbers('watch for breakout')).toEqual([]);
  });
});

describe('plan direction helpers', () => {
  it('recognizes bearish and bullish synonyms', () => {
    expect(isPlanDirectionBearish('BEARISH')).toBe(true);
    expect(isPlanDirectionBearish('SHORT')).toBe(true);
    expect(isPlanDirectionBearish('bearish')).toBe(true);
    expect(isPlanDirectionBullish('BULLISH')).toBe(true);
    expect(isPlanDirectionBullish('LONG')).toBe(true);
    expect(isPlanDirectionBullish('long')).toBe(true);
  });

  it('does not cross-classify directions', () => {
    expect(isPlanDirectionBearish('BULLISH')).toBe(false);
    expect(isPlanDirectionBullish('BEARISH')).toBe(false);
    expect(isPlanDirectionBearish('')).toBe(false);
    expect(isPlanDirectionBullish(undefined)).toBe(false);
  });
});

describe('buildPlanLevelOverlays', () => {
  it('maps entry, targets, and invalidation to overlay kinds', () => {
    const overlays = buildPlanLevelOverlays({
      direction: 'LONG',
      entry: '$67,500 - $68,500',
      targets: ['$70,200', '$72,500'],
      invalidation: 'Below $66,500',
      timing: 'T1 within 3–5 days',
    });
    expect(overlays).toEqual([
      { price: 67500, kind: 'level', axisLabel: 'Entry' },
      { price: 68500, kind: 'level', axisLabel: 'Entry' },
      { price: 70200, kind: 'target', axisLabel: 'Target 1' },
      { price: 72500, kind: 'target', axisLabel: 'Target 2' },
      { price: 66500, kind: 'invalidation', axisLabel: 'Invalidation' },
    ]);
  });

  it('maps uncomma-separated BTC-style plan prices to overlays', () => {
    const overlays = buildPlanLevelOverlays({
      direction: 'LONG',
      entry: '$62800 - $62900',
      targets: ['$63150', '$63300', '$63500'],
      invalidation: 'Below $62300',
      timing: 'T1 likely within 3–5 days',
    });
    expect(overlays).toEqual([
      { price: 62800, kind: 'level', axisLabel: 'Entry' },
      { price: 62900, kind: 'level', axisLabel: 'Entry' },
      { price: 63150, kind: 'target', axisLabel: 'Target 1' },
      { price: 63300, kind: 'target', axisLabel: 'Target 2' },
      { price: 63500, kind: 'target', axisLabel: 'Target 3' },
      { price: 62300, kind: 'invalidation', axisLabel: 'Invalidation' },
    ]);
  });

  it('uses single entry line for one parsed price', () => {
    const overlays = buildPlanLevelOverlays({
      direction: 'LONG',
      entry: '100',
      targets: ['110'],
      invalidation: '95',
      timing: '1h',
    });
    expect(overlays).toEqual([
      { price: 100, kind: 'level', axisLabel: 'Entry' },
      { price: 110, kind: 'target', axisLabel: 'Target' },
      { price: 95, kind: 'invalidation', axisLabel: 'Invalidation' },
    ]);
  });
});

describe('buildPlanEntryZone', () => {
  it('returns low/high band for two entry prices', () => {
    expect(
      buildPlanEntryZone({
        direction: 'LONG',
        entry: '$62850 - $63000',
        targets: ['$63500'],
        invalidation: 'Below $62000',
        timing: '2d',
      }),
    ).toEqual({ low: 62850, high: 63000 });
  });

  it('returns null for a single entry price', () => {
    expect(
      buildPlanEntryZone({
        direction: 'LONG',
        entry: '$62850',
        targets: ['$63500'],
        invalidation: 'Below $62000',
        timing: '2d',
      }),
    ).toBeNull();
  });
});
