// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { LineStyle } from 'lightweight-charts';
import {
  patternOverlayStyle,
  patternShapeColorForBias,
  patternTrendlineLineStyle,
} from './price-overlay-style';
import type { PriceOverlay } from '../../pattern/pattern-recognition.service';

describe('price-overlay-style', () => {
  it('maps bias to shape colors', () => {
    expect(patternShapeColorForBias('bullish')).not.toBe(
      patternShapeColorForBias('bearish'),
    );
    expect(patternShapeColorForBias(undefined)).toBe(
      patternShapeColorForBias('neutral'),
    );
  });

  it('uses dashed style for projection trendlines', () => {
    expect(patternTrendlineLineStyle('projection target')).toBe(
      LineStyle.Dashed,
    );
    expect(patternTrendlineLineStyle('support')).toBe(LineStyle.Solid);
  });

  it('styles plan target overlays', () => {
    const overlay: PriceOverlay = {
      source: 'plan',
      kind: 'target',
      price: 100,
      planDirection: 'long',
    };
    const style = patternOverlayStyle(overlay);
    expect(style.lineWidth).toBe(1);
    expect(style.lineStyle).toBe(LineStyle.Solid);
  });
});
