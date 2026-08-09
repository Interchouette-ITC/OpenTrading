// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { buildSealedNativeAxisTicks } from './sealed-axis';

describe('chart-sealed-axis', () => {
  it('buildSealedNativeAxisTicks matches Pattern-style Jul / day numbers', () => {
    const from = Date.UTC(2026, 6, 1) / 1000;
    const to = Date.UTC(2026, 6, 16) / 1000;
    const ticks = buildSealedNativeAxisTicks(from, to, 'en-US');
    const labels = ticks.map((t) => t.label);
    expect(labels[0]?.toLowerCase()).toMatch(/jul/);
    expect(labels.slice(1)).toEqual(
      expect.arrayContaining(['3', '5', '7', '9', '11', '13', '15']),
    );
    expect(labels.every((l) => !/jul\s*1/i.test(l))).toBe(true);
  });
});
