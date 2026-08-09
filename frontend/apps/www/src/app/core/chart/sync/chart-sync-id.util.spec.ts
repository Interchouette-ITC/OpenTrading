// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { chartSyncId, priceChartSyncId } from './chart-sync-id.util';

describe('chart-sync-id.util', () => {
  it('builds unique sync ids per pane', () => {
    expect(priceChartSyncId('s1')).toBe('s1::price');
    expect(chartSyncId('s1', 'macd')).toBe('s1::macd');
    expect(chartSyncId('section-0', 'volume')).toBe('section-0::volume');
  });
});
