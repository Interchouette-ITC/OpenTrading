// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { CHART_LOAD_DEBUG_STORAGE_KEY } from '../../constants/storage-keys';

/** Resolves whether chart load / sync debug logging is active. */
export function resolveChartLoadDebugEnabled(envFlag: boolean): boolean {
  if (envFlag) {
    return true;
  }
  if (typeof localStorage === 'undefined') {
    return false;
  }
  try {
    return localStorage.getItem(CHART_LOAD_DEBUG_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
