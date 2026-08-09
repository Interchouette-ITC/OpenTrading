// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Viewport orientation for layout storage buckets. */
export type ViewportOrientation = 'landscape' | 'portrait';

/**
 * Landscape when width ≥ height; portrait otherwise.
 * Equal sides count as landscape.
 */
export function viewportOrientation(
  widthPx: number = typeof window !== 'undefined' ? window.innerWidth : 0,
  heightPx: number = typeof window !== 'undefined' ? window.innerHeight : 0,
): ViewportOrientation {
  if (!Number.isFinite(widthPx) || !Number.isFinite(heightPx)) {
    return 'landscape';
  }
  return widthPx >= heightPx ? 'landscape' : 'portrait';
}

/** Opposite of {@link viewportOrientation}. */
export function oppositeOrientation(
  orient: ViewportOrientation,
): ViewportOrientation {
  return orient === 'landscape' ? 'portrait' : 'landscape';
}
