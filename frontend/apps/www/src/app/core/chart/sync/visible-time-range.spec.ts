// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  computeExtendedVisibleTimeRangeForAddedBars,
  computeVisibleTimeRangeForTailBar,
} from './visible-time-range';

describe('visible-time-range', () => {
  it('extends tail-anchored visible time range when bar count grows', () => {
    const result = computeExtendedVisibleTimeRangeForAddedBars(
      500,
      501,
      { from: 100, to: 499 },
      { from: 1_000_000 + 100 * 60, to: 1_000_000 + 499 * 60 },
      60,
    );

    expect(result.applied).toBe(true);
    expect(result.range).toEqual({
      from: 1_000_000 + 101 * 60,
      to: 1_000_000 + 500 * 60,
    });
  });

  it('computeVisibleTimeRangeForTailBar preserves window width on new bar', () => {
    const before = {
      from: 1_000_000 + 100 * 60,
      to: 1_000_000 + 499 * 60,
    };
    const tailOpenTimeMs = (1_000_000 + 500 * 60) * 1000;

    const result = computeVisibleTimeRangeForTailBar(before, tailOpenTimeMs);

    expect(result).toEqual({
      from: 1_000_000 + 101 * 60,
      to: 1_000_000 + 500 * 60,
    });
  });
});
