// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';

/** Bumps signals for Electron main-menu actions. */
@Injectable({
  providedIn: 'root',
})
export class ElectronMainMenuActionsService {
  private readonly addSymbolRequestSignal = signal(0);
  private readonly screenshotRequestSignal = signal(0);

  readonly addSymbolRequest = this.addSymbolRequestSignal.asReadonly();
  readonly screenshotRequest = this.screenshotRequestSignal.asReadonly();

  /** Request add symbol. */
  requestAddSymbol(): void {
    this.addSymbolRequestSignal.update((count) => count + 1);
  }

  /** Request screenshot. */
  requestScreenshot(): void {
    this.screenshotRequestSignal.update((count) => count + 1);
  }
}
