// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { isDesktopShell } from '../constants/api.constants';
import { environment } from '../../../environments/environment';
import type { LegalAcceptanceContext } from '../constants/legal.constants';

/** Whether is local host. */
export function isLocalHost(): boolean {
  if (typeof globalThis === 'undefined' || !('location' in globalThis)) {
    return false;
  }
  const host = (
    globalThis as Window & typeof globalThis
  ).location.hostname.toLowerCase();
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host.endsWith('.local')
  );
}

/** Whether is hosted web. */
export function isHostedWeb(): boolean {
  return environment.hostedDemo && !isDesktopShell() && !isLocalHost();
}

/** Human-readable deployment label for diagnostics and feedback payloads. */
export function deploymentContextLabel(
  legalContext: LegalAcceptanceContext | null,
): string {
  if (legalContext === 'desktop') {
    return 'Desktop app';
  }
  if (isLocalHost()) {
    return 'Self-hosted web (Docker/local)';
  }
  if (environment.hostedDemo) {
    return 'Hosted demo';
  }
  return 'Self-hosted web';
}
