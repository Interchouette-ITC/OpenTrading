// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { environment } from '../../../environments/environment';
import { enableOtNamespaces, otDebug } from '../logging';

let turnNsArmed = false;

/** Logs under `ot:pattern:turn` when `environment.patternTurnDebug` is true. */
export function logPatternTurn(
  turnId: number,
  phase: string,
  detail: Record<string, unknown> = {},
): void {
  if (!environment.patternTurnDebug) {
    return;
  }
  if (!turnNsArmed) {
    enableOtNamespaces('ot:pattern:turn');
    turnNsArmed = true;
  }
  otDebug('ot:pattern:turn', phase, {
    turnId,
    ...detail,
  });
}
