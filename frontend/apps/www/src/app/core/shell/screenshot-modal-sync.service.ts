// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { inject, Injectable, NgZone } from '@angular/core';
import { Observable } from 'rxjs';

const KEY_MAIN = 'screenshot-modal-main';
const KEY_POPUP = 'screenshot-modal-popup';
const VALUE_OPEN = '1';

/**
 * Syncs "screenshot modal open" state across main and popup windows via localStorage.
 * sessionStorage cannot be used: it is per-window and does not fire storage events
 * in other tabs/popups. We clear our key on beforeunload so state does not persist.
 */
@Injectable({
  providedIn: 'root',
})
export class ScreenshotModalSyncService {
  /** True if we are the popup (opener exists). */
  private readonly isPopup = typeof window !== 'undefined' && !!window.opener;

  /** Key this window writes when its screenshot modal opens/closes. */
  private readonly myKey = this.isPopup ? KEY_POPUP : KEY_MAIN;

  /** Key we read to know if the other window has its modal open. */
  private readonly otherKey = this.isPopup ? KEY_MAIN : KEY_POPUP;

  private readonly ngZone = inject(NgZone);

  /** Constructs the instance. */
  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => this.setMyModalOpen(false));
    }
  }

  /**
   * Emits true when the other window has opened its screenshot modal, false when closed.
   * Fires on subscribe with current state, then on each storage event from the other window.
   */
  get otherWindowModalOpen$(): Observable<boolean> {
    return new Observable<boolean>((subscriber) => {
      const current = this.readOther();
      subscriber.next(current);

      const handler = (event: StorageEvent): void => {
        if (event.key === this.otherKey) {
          const open = event.newValue === VALUE_OPEN;
          this.ngZone.run(() => subscriber.next(open));
        }
      };
      window.addEventListener('storage', handler);
      return () => window.removeEventListener('storage', handler);
    });
  }

  /** Call when this window's screenshot modal opens (true) or closes (false). */
  setMyModalOpen(open: boolean): void {
    try {
      if (open) {
        localStorage.setItem(this.myKey, VALUE_OPEN);
      } else {
        localStorage.removeItem(this.myKey);
      }
    } catch {
      // Ignore (e.g. private mode).
    }
  }

  private readOther(): boolean {
    try {
      return localStorage.getItem(this.otherKey) === VALUE_OPEN;
    } catch {
      return false;
    }
  }
}
