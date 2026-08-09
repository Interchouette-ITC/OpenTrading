// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';
import { ModalOpenCloseService } from '../shell/modal-open-close.service';

export interface AlertSoundsModalOpenOptions {
  /** Preview loudness for library Play buttons; defaults to global volume when unset. */
  previewVolume?: number;
}

/** Modal open/close state for the alert sounds picker. */
@Injectable({
  providedIn: 'root',
})
export class AlertSoundsModalService extends ModalOpenCloseService {
  private readonly previewVolumeSignal = signal<number | undefined>(undefined);

  readonly previewVolume = this.previewVolumeSignal.asReadonly();

  /** Opens the modal and stores optional preview volume. */
  override open(options?: AlertSoundsModalOpenOptions): void {
    this.previewVolumeSignal.set(options?.previewVolume);
    super.open();
  }

  /** Closes the modal and clears preview volume. */
  override close(): void {
    this.previewVolumeSignal.set(undefined);
    super.close();
  }
}
