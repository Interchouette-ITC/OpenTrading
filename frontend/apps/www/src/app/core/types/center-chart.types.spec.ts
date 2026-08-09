// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { PriceCandleMode, isPriceCandleMode } from './center-chart.types';

describe('PriceCandleMode', () => {
  it('recognizes candle modes', () => {
    expect(isPriceCandleMode(PriceCandleMode.Candles)).toBe(true);
    expect(isPriceCandleMode(PriceCandleMode.HeikinAshi)).toBe(true);
    expect(isPriceCandleMode(PriceCandleMode.Renko)).toBe(true);
    expect(isPriceCandleMode('heikinAshi')).toBe(true);
    expect(isPriceCandleMode('renko')).toBe(true);
  });

  it('rejects unknown modes', () => {
    expect(isPriceCandleMode('unknown')).toBe(false);
    expect(isPriceCandleMode(null)).toBe(false);
  });
});
