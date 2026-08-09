// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';

/** Bumps a signal when the Electron menu requests an AI-chat screenshot. */
@Injectable({
  providedIn: 'root',
})
export class ElectronAiChatMenuActionsService {
  private readonly screenshotRequestSignal = signal(0);

  readonly screenshotRequest = this.screenshotRequestSignal.asReadonly();

  /** Requests screenshot. */
  requestScreenshot(): void {
    this.screenshotRequestSignal.update((count) => count + 1);
  }
}
