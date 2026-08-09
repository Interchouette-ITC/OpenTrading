// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  type ViewportOrientation,
  viewportOrientation,
} from './viewport-orientation.util';

type OrientFlagMap = {
  landscape?: string;
  portrait?: string;
};

/**
 * Reads an orientation-keyed expand flag. Missing or invalid value → default.
 */
export function readOrientationFlag(
  storageKey: string,
  defaultValue: boolean,
  orient: ViewportOrientation = viewportOrientation(),
): boolean {
  if (typeof localStorage === 'undefined') {
    return defaultValue;
  }
  const raw = localStorage.getItem(storageKey);
  if (raw === null) {
    return defaultValue;
  }
  try {
    const parsed = JSON.parse(raw) as OrientFlagMap;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return defaultValue;
    }
    const side = parsed[orient];
    if (side === '1') return true;
    if (side === '0') return false;
    return defaultValue;
  } catch {
    return defaultValue;
  }
}

/**
 * Writes one orientation side of an expand flag map.
 */
export function writeOrientationFlag(
  storageKey: string,
  value: boolean,
  orient: ViewportOrientation = viewportOrientation(),
): void {
  if (typeof localStorage === 'undefined') {
    return;
  }
  let map: OrientFlagMap = {};
  const raw = localStorage.getItem(storageKey);
  if (raw != null) {
    try {
      const parsed = JSON.parse(raw) as OrientFlagMap;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        map = { ...parsed };
      }
    } catch {
      map = {};
    }
  }
  map[orient] = value ? '1' : '0';
  localStorage.setItem(storageKey, JSON.stringify(map));
}
