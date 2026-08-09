// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import { FEEDBACK_LAST_SUBMIT_STORAGE_KEY } from '../constants/storage-keys';
import { ModalOpenCloseService } from './modal-open-close.service';

export const FEEDBACK_SUBMIT_COOLDOWN_MS = 30_000;

/** Opens/closes the feedback modal; enforces submit cooldown. */
@Injectable({
  providedIn: 'root',
})
export class FeedbackModalService extends ModalOpenCloseService {
  /** Opens the modal when it is not already open. */
  override open(): void {
    if (this.isOpen()) {
      return;
    }
    super.open();
  }

  /** Milliseconds until another submission is allowed; 0 when ready. */
  cooldownRemainingMs(): number {
    const raw = sessionStorage.getItem(FEEDBACK_LAST_SUBMIT_STORAGE_KEY);
    if (!raw) {
      return 0;
    }
    const lastSubmitAt = Number(raw);
    if (!Number.isFinite(lastSubmitAt)) {
      return 0;
    }
    return Math.max(
      0,
      FEEDBACK_SUBMIT_COOLDOWN_MS - (Date.now() - lastSubmitAt),
    );
  }

  /** Stores the last successful submit timestamp in sessionStorage. */
  recordSuccessfulSubmit(): void {
    sessionStorage.setItem(
      FEEDBACK_LAST_SUBMIT_STORAGE_KEY,
      String(Date.now()),
    );
  }
}
