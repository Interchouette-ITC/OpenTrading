// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Resolves after ms milliseconds.
 */
export function delayMs(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Delay (ms) before screenshot capture. */
export const CAPTURE_DELAY_MS = 150;
