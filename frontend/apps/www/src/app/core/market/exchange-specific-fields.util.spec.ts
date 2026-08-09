// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  exchangeSpecificDisplayEntries,
  exchangeSpecificDisplayRows,
} from './exchange-specific-fields.util';

describe('exchangeSpecificDisplayEntries', () => {
  it('labels and formats Deribit fields', () => {
    const entries = exchangeSpecificDisplayEntries(11, {
      estimated_delivery_price: 63249.69,
      interest_value: 0.058942838683285,
      max_price: 64214.5,
      min_price: 62316,
    });
    expect(entries.map((entry) => entry.label)).toEqual([
      'Est. delivery price',
      'Interest value',
      'Min price',
      'Max price',
    ]);
    expect(entries[0]?.title).toContain('Deribit');
    expect(entries[0]?.value).toContain('63');
  });

  it('labels and formats Hyperliquid fields including impact prices', () => {
    const entries = exchangeSpecificDisplayEntries(10, {
      dayBaseVlm: 27826.96761,
      dayNtlVlm: 1744330622.2462907,
      impactPxs: [63328, 63329],
      midPx: 63328.5,
      premium: -0.0000473694,
      prevDayPx: 62323,
    });
    expect(entries.find((entry) => entry.key === 'premium')?.label).toBe(
      'Premium',
    );
    expect(entries.find((entry) => entry.key === 'impactPxs')?.value).toBe(
      '63 328,00 · 63 329,00',
    );
  });
});

describe('exchangeSpecificDisplayRows', () => {
  it('chunks entries into pairs', () => {
    const rows = exchangeSpecificDisplayRows([
      { key: 'a', label: 'A', title: 'A', value: '1' },
      { key: 'b', label: 'B', title: 'B', value: '2' },
      { key: 'c', label: 'C', title: 'C', value: '3' },
    ]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveLength(2);
    expect(rows[1]).toHaveLength(1);
  });
});
