// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';

/** Cross-window UI intent to show the chat screenshot carousel strip. */
@Injectable({
  providedIn: 'root',
})
export class ScreenshotListUiService {
  /** Incremented when the screenshot list strip should open. */
  readonly openRequest = signal(0);

  /** Request open. */
  requestOpen(): void {
    this.openRequest.update((n) => n + 1);
  }
}
