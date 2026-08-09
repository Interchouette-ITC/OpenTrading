// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';

/** Root-level readiness flag for the pattern-reco price chart LWC shell. */
@Injectable({
  providedIn: 'root',
})
export class PatternRecoChartShellService {
  private readonly shellReady = signal(false);

  /** True when the pattern-reco chart has an active LWC instance. */
  hasActiveShell(): boolean {
    return this.shellReady();
  }

  /** Updated by the pattern-reco price chart when its shell is created or destroyed. */
  setShellReady(ready: boolean): void {
    this.shellReady.set(ready);
  }
}
