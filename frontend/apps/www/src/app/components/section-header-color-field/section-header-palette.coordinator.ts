// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';

/** Ensures at most one section-header color palette is open. */
@Injectable({
  providedIn: 'root',
})
export class SectionHeaderPaletteCoordinator {
  private readonly openIdSignal = signal<string | null>(null);

  readonly openId = this.openIdSignal.asReadonly();

  /** Returns whether the palette for `id` is open. */
  isOpen(id: string): boolean {
    return this.openIdSignal() === id;
  }

  /** Opens `id`, or closes it when it is already open. */
  toggle(id: string): void {
    this.openIdSignal.update((current) => (current === id ? null : id));
  }

  /** Closes the open palette when it matches `id`. */
  close(id: string): void {
    if (this.openIdSignal() === id) {
      this.openIdSignal.set(null);
    }
  }

  /** Closes any open palette. */
  closeAll(): void {
    this.openIdSignal.set(null);
  }
}
