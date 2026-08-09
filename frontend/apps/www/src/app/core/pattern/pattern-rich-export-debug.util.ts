// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { environment } from '../../../environments/environment';
import { enableOtNamespaces, otDebug } from '../logging';

let exportNsArmed = false;

/** Logs under `ot:pattern:export` when `environment.patternRichExportDebug` is true. */
export function logPatternRichExport(
  step: string,
  detail?: Record<string, unknown>,
): void {
  if (!environment.patternRichExportDebug) {
    return;
  }
  if (!exportNsArmed) {
    enableOtNamespaces('ot:pattern:export');
    exportNsArmed = true;
  }
  if (detail && Object.keys(detail).length > 0) {
    otDebug('ot:pattern:export', step, detail);
    return;
  }
  otDebug('ot:pattern:export', step);
}
