// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { alignOverlayPriceToViewport } from './pattern-overlay-price.util';

const viewport = {
  bar_offset: 0,
  bar_count: 100,
  price_low: 52_000,
  price_high: 66_000,
};

describe('pattern-overlay-price.util', () => {
  it('returns null for null price', () => {
    expect(alignOverlayPriceToViewport(null, viewport)).toBeNull();
  });

  it('passes through in-band prices', () => {
    expect(alignOverlayPriceToViewport(60_000, viewport)).toBe(60_000);
  });

  it('passes through when viewport lacks price bounds', () => {
    expect(
      alignOverlayPriceToViewport(75_000, { bar_offset: 0, bar_count: 0 }),
    ).toBe(75_000);
  });

  it('clamps prices above the visible band to price_high', () => {
    expect(alignOverlayPriceToViewport(75_000, viewport)).toBe(66_000);
  });

  it('clamps prices below the visible band to price_low', () => {
    expect(alignOverlayPriceToViewport(45_000, viewport)).toBe(52_000);
  });
});
