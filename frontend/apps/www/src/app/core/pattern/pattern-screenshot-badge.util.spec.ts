// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  formatPatternBadgeDisplay,
  computePatternBadgeLayout,
} from './pattern-screenshot-badge.util';

describe('formatPatternBadgeDisplay', () => {
  it('uppercases pattern name and normalizes bias', () => {
    expect(formatPatternBadgeDisplay('Descending Triangle', 'bearish')).toEqual(
      {
        title: 'DESCENDING TRIANGLE',
        biasLabel: 'bearish',
        biasColor: '#ff5252',
      },
    );
  });

  it('uses neutral color for unknown bias', () => {
    expect(formatPatternBadgeDisplay('Rectangle', undefined)).toEqual({
      title: 'RECTANGLE',
      biasLabel: 'neutral',
      biasColor: '#f0b429',
    });
  });
});

describe('computePatternBadgeLayout', () => {
  it('fits title and bias inside the badge box', () => {
    const display = formatPatternBadgeDisplay('Bull Flag', 'bullish');
    const layout = computePatternBadgeLayout(800, display);
    expect(layout.biasX + display.biasLabel.length * 4).toBeLessThanOrEqual(
      layout.boxX + layout.boxW,
    );
    expect(layout.titleX).toBeGreaterThanOrEqual(layout.boxX);
  });
});
