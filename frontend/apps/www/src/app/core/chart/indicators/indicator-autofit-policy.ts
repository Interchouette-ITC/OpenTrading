// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Resolves next interval and whether sticky autofit policy must clear. */
export function resolveIndicatorIntervalSticky(
  prevInterval: string,
  nextInterval: string | undefined,
  defaultInterval: string,
): { interval: string; clearSticky: boolean } {
  const interval = nextInterval ?? defaultInterval;
  return {
    interval,
    clearSticky: prevInterval !== interval,
  };
}

/**
 * During an active load, policy Y must not run until settle finalizes X.
 * Mid-load fit + settle re-fit causes a visible Y jump.
 */
export function deferIndicatorPolicyYUntilSettle(loadActive: boolean): boolean {
  return loadActive;
}
