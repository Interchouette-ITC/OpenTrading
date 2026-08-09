// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  LAYOUT_FLOOR_SLACK_REM,
  LAYOUT_NEAR_ZERO_REM,
} from './sidebar-layout.constants';

/** True when a leftover/gap rem is empty for layout purposes. */
export function remNearZero(rem: number): boolean {
  return rem < LAYOUT_NEAR_ZERO_REM;
}

/** True when `rem` is still at/under a floor (with floor slack). */
export function remAtOrBelowFloor(rem: number, floor: number): boolean {
  return rem <= floor + LAYOUT_FLOOR_SLACK_REM;
}

/** True when `rem` is meaningfully above a floor. */
export function remAboveFloor(rem: number, floor: number): boolean {
  return rem > floor + LAYOUT_FLOOR_SLACK_REM;
}

/** Rounds a number to 2 decimal places for log / dump lines. */
export function remRound2(value: number | null | undefined): number | null {
  if (value == null) return null;
  return Math.round(value * 100) / 100;
}
