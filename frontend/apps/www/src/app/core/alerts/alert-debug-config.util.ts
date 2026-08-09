// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ALERT_DEBUG_STORAGE_KEY } from '../constants/storage-keys';

/** Resolves whether alert eval debug logging is active. */
export function resolveAlertDebugEnabled(envFlag: boolean): boolean {
  if (envFlag) {
    return true;
  }
  if (typeof localStorage === 'undefined') {
    return false;
  }
  try {
    return localStorage.getItem(ALERT_DEBUG_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
