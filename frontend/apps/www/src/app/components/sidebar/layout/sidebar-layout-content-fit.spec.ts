// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  planContentFitRem,
  planHealOverstatedContentFitCeiling,
} from './sidebar-layout-content-fit';

describe('planContentFitRem', () => {
  const base = {
    pageCapRem: 40,
    loadingSlotCapRem: null as number | null,
    measuredRem: 0,
    naturalRem: null as number | null,
    ceilingRem: null as number | null,
    storedRem: 12,
    defaultRem: 14,
    storedDefaultSlackRem: 8,
  };

  it('prefers loading slot cap when present', () => {
    expect(planContentFitRem({ ...base, loadingSlotCapRem: 9 })).toBe(9);
  });

  it('prefers measured content under page cap', () => {
    expect(planContentFitRem({ ...base, measuredRem: 22 })).toBe(22);
    expect(planContentFitRem({ ...base, measuredRem: 50 })).toBe(40);
  });

  it('falls back to ceiling then stored then default', () => {
    expect(planContentFitRem({ ...base, ceilingRem: 18 })).toBe(18);
    expect(planContentFitRem(base)).toBe(12);
    expect(planContentFitRem({ ...base, storedRem: 0 })).toBe(14);
  });
});

describe('planHealOverstatedContentFitCeiling', () => {
  it('returns null when ceiling is absent or not overstated', () => {
    expect(
      planHealOverstatedContentFitCeiling({
        ceilingRem: null,
        pageRem: 50,
        measuredRem: 10,
        pageCapRem: 40,
        loadingSlotCapRem: null,
        defaultRem: 14,
        detailMinEpsilon: 7.26,
      }),
    ).toBeNull();
    expect(
      planHealOverstatedContentFitCeiling({
        ceilingRem: 20,
        pageRem: 50,
        measuredRem: 10,
        pageCapRem: 40,
        loadingSlotCapRem: null,
        defaultRem: 14,
        detailMinEpsilon: 7.26,
      }),
    ).toBeNull();
  });

  it('heals to measured under page cap when overstated', () => {
    expect(
      planHealOverstatedContentFitCeiling({
        ceilingRem: 80,
        pageRem: 50,
        measuredRem: 22,
        pageCapRem: 40,
        loadingSlotCapRem: null,
        defaultRem: 14,
        detailMinEpsilon: 7.26,
      }),
    ).toBe(22);
  });
});
