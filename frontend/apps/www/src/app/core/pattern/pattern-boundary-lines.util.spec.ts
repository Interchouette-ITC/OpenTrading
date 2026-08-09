// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  lineLabelHintsLower,
  lineLabelHintsUpper,
} from './pattern-boundary-lines.util';

describe('pattern-boundary-lines label hints', () => {
  it('classifies upper boundary labels', () => {
    expect(lineLabelHintsUpper('upper_trendline')).toBe(true);
    expect(lineLabelHintsUpper('resistance')).toBe(true);
    expect(lineLabelHintsUpper('range_top')).toBe(true);
    expect(lineLabelHintsUpper('neckline_high')).toBe(true);
    expect(lineLabelHintsUpper('neckline')).toBe(false);
  });

  it('classifies lower boundary labels', () => {
    expect(lineLabelHintsLower('lower_trendline')).toBe(true);
    expect(lineLabelHintsLower('support')).toBe(true);
    expect(lineLabelHintsLower('double_bottom')).toBe(true);
    expect(lineLabelHintsLower('neckline_low')).toBe(true);
    expect(lineLabelHintsLower('neckline')).toBe(false);
  });
});
