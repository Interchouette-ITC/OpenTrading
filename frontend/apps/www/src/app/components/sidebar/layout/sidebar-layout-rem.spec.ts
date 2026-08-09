// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  remAboveFloor,
  remAtOrBelowFloor,
  remNearZero,
  remRound2,
} from './sidebar-layout-rem';

describe('sidebar-layout-rem', () => {
  it('remNearZero treats tiny rem as empty', () => {
    expect(remNearZero(0)).toBe(true);
    expect(remNearZero(0.04)).toBe(true);
    expect(remNearZero(0.05)).toBe(false);
  });

  it('floor helpers use LAYOUT_FLOOR_SLACK_REM', () => {
    expect(remAtOrBelowFloor(6.5, 6.5)).toBe(true);
    expect(remAtOrBelowFloor(7.0, 6.5)).toBe(true);
    expect(remAtOrBelowFloor(7.1, 6.5)).toBe(false);
    expect(remAboveFloor(7.1, 6.5)).toBe(true);
    expect(remAboveFloor(6.5, 6.5)).toBe(false);
  });

  it('remRound2 rounds to two decimals', () => {
    expect(remRound2(1.234)).toBe(1.23);
    expect(remRound2(null)).toBeNull();
  });
});
