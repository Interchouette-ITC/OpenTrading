// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  captureLockedRatio,
  computeLockedRatioYRange,
  priceRangePerBar,
  visibleBarSpanChangedForLock,
} from './chart-price-lock.util';

describe('chart-price-lock.util', () => {
  describe('priceRangePerBar', () => {
    it('returns price span divided by visible bar count', () => {
      expect(priceRangePerBar(100, 200, 50)).toBe(2);
    });

    it('returns null when bar span is zero or negative', () => {
      expect(priceRangePerBar(100, 200, 0)).toBeNull();
      expect(priceRangePerBar(100, 200, -10)).toBeNull();
    });
  });

  describe('visibleBarSpanChangedForLock', () => {
    it('returns false when bar count is unchanged (pan)', () => {
      expect(visibleBarSpanChangedForLock(50, 50)).toBe(false);
      expect(visibleBarSpanChangedForLock(50, 50.0000000001)).toBe(false);
    });

    it('returns true when bar count changed (zoom)', () => {
      expect(visibleBarSpanChangedForLock(50, 40)).toBe(true);
      expect(visibleBarSpanChangedForLock(50, 60)).toBe(true);
    });
  });

  describe('captureLockedRatio', () => {
    it('captures ratio and bar span from chart state', () => {
      expect(
        captureLockedRatio({
          priceFrom: 100,
          priceTo: 200,
          logicalFrom: 10,
          logicalTo: 60,
        }),
      ).toEqual({ ok: true, priceRangePerBar: 2, barSpan: 50 });
    });

    it('fails when logical range is invalid', () => {
      expect(
        captureLockedRatio({
          priceFrom: 100,
          priceTo: 200,
          logicalFrom: 10,
          logicalTo: 10,
        }),
      ).toEqual({ ok: false });
    });
  });

  describe('computeLockedRatioYRange', () => {
    const base = {
      locked: true,
      priceRangePerBar: 2,
      lastAppliedBarSpan: 50,
      currentPriceFrom: 100,
      currentPriceTo: 200,
    };

    it('skips when not locked', () => {
      expect(
        computeLockedRatioYRange({
          ...base,
          locked: false,
          priceRangePerBar: null,
          barSpan: 50,
        }),
      ).toEqual({ action: 'skip', reason: 'not_locked' });
    });

    it('skips on pan (same visible bar count)', () => {
      expect(
        computeLockedRatioYRange({
          ...base,
          barSpan: 50,
        }),
      ).toEqual({ action: 'skip', reason: 'pan_only' });
    });

    it('skips when bar span is invalid', () => {
      expect(
        computeLockedRatioYRange({
          ...base,
          barSpan: 0,
        }),
      ).toEqual({ action: 'skip', reason: 'invalid' });
    });

    it('rescales Y on zoom using saved ratio and current Y midpoint', () => {
      expect(
        computeLockedRatioYRange({
          ...base,
          barSpan: 25,
        }),
      ).toEqual({
        action: 'set',
        from: 125,
        to: 175,
        barSpan: 25,
      });
    });

    it('zoom out widens Y proportionally', () => {
      const result = computeLockedRatioYRange({
        ...base,
        barSpan: 100,
      });
      expect(result).toEqual({
        action: 'set',
        from: 50,
        to: 250,
        barSpan: 100,
      });
    });

    it('regression: auto fit then zoom uses updated ratio not stale lock ratio', () => {
      const ratioAfterAutoFit = priceRangePerBar(10, 20, 50);
      expect(ratioAfterAutoFit).toBe(0.2);

      const zoomResult = computeLockedRatioYRange({
        locked: true,
        priceRangePerBar: ratioAfterAutoFit,
        lastAppliedBarSpan: 50,
        barSpan: 25,
        currentPriceFrom: 10,
        currentPriceTo: 20,
      });

      expect(zoomResult).toEqual({
        action: 'set',
        from: 12.5,
        to: 17.5,
        barSpan: 25,
      });
    });

    it('regression: stale ratio after auto fit would produce wrong Y on zoom', () => {
      const staleRatio = priceRangePerBar(100, 200, 50);
      expect(staleRatio).toBe(2);

      const wrongZoom = computeLockedRatioYRange({
        locked: true,
        priceRangePerBar: staleRatio,
        lastAppliedBarSpan: 50,
        barSpan: 25,
        currentPriceFrom: 10,
        currentPriceTo: 20,
      });

      expect(wrongZoom).toEqual({
        action: 'set',
        from: -10,
        to: 40,
        barSpan: 25,
      });

      const correctRatio = priceRangePerBar(10, 20, 50);
      const correctZoom = computeLockedRatioYRange({
        locked: true,
        priceRangePerBar: correctRatio,
        lastAppliedBarSpan: 50,
        barSpan: 25,
        currentPriceFrom: 10,
        currentPriceTo: 20,
      });

      expect(correctZoom).toEqual({
        action: 'set',
        from: 12.5,
        to: 17.5,
        barSpan: 25,
      });
    });
  });
});
