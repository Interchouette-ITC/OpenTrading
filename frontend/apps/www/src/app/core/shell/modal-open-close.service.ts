// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { signal } from '@angular/core';

/** Shared open/close signal for modal host components. */
export abstract class ModalOpenCloseService {
  private readonly openSignal = signal(false);

  readonly isOpen = this.openSignal.asReadonly();

  /** Sets the open signal to true. */
  open(): void {
    this.openSignal.set(true);
  }

  /** Sets the open signal to false. */
  close(): void {
    this.openSignal.set(false);
  }
}
