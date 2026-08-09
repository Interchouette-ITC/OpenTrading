// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, computed, inject, signal } from '@angular/core';
import { environment } from '../../../environments/environment';
import { isDesktopShell } from '../constants/api.constants';
import {
  LEGAL_VERSION,
  type LegalAcceptanceContext,
} from '../constants/legal.constants';
import { LEGAL_ACCEPTANCE_STORAGE_KEY } from '../constants/storage-keys';
import { LocalStorageService } from './local-storage.service';

interface LegalAcceptanceRecord {
  version: string;
  acceptedAt: string;
  context: LegalAcceptanceContext;
}

/** Tracks legal acceptance version/context and gate open state. */
@Injectable({
  providedIn: 'root',
})
export class LegalAcceptanceService {
  private readonly storage = inject(LocalStorageService);
  private readonly readOnlyOpenSignal = signal(false);
  private readonly acceptanceRevisionSignal = signal(0);

  readonly readOnlyOpen = this.readOnlyOpenSignal.asReadonly();

  readonly context = computed<LegalAcceptanceContext | null>(() => {
    if (isDesktopShell()) {
      return 'desktop';
    }
    if (environment.hostedDemo) {
      return 'hosted';
    }
    return null;
  });

  readonly requiresLegalGate = computed(() => this.context() !== null);

  readonly shouldShowGate = computed(() => {
    this.acceptanceRevisionSignal();
    const context = this.context();
    if (!context) {
      return false;
    }
    const rec = this.getAcceptanceRecord();
    if (!rec) {
      return true;
    }
    return rec.version !== LEGAL_VERSION || rec.context !== context;
  });

  readonly isOpen = computed(
    () => this.shouldShowGate() || this.readOnlyOpenSignal(),
  );

  readonly privacyAssetPath = computed(() => {
    return this.context() === 'desktop'
      ? 'assets/legal/PRIVACY_DESKTOP.md'
      : 'assets/legal/PRIVACY_HOSTED.md';
  });

  readonly riskAssetPath = 'assets/legal/RISK_DISCLAIMER.md';

  readonly isReadOnly = computed(
    () => this.readOnlyOpenSignal() && !this.shouldShowGate(),
  );

  /** Opens the legal modal in read-only mode in every runtime. */
  openReadOnly(): void {
    this.readOnlyOpenSignal.set(true);
  }

  /** Closes the read-only legal modal. */
  close(): void {
    this.readOnlyOpenSignal.set(false);
  }

  /** Persists acceptance for the current LEGAL_VERSION and context. */
  acceptCurrentVersion(): void {
    const context = this.context();
    if (!context) {
      return;
    }
    const next: LegalAcceptanceRecord = {
      version: LEGAL_VERSION,
      acceptedAt: new Date().toISOString(),
      context,
    };
    this.storage.set(LEGAL_ACCEPTANCE_STORAGE_KEY, next);
    this.acceptanceRevisionSignal.update((value) => value + 1);
    this.readOnlyOpenSignal.set(false);
  }

  private getAcceptanceRecord(): LegalAcceptanceRecord | null {
    const rec = this.storage.get<LegalAcceptanceRecord | null>(
      LEGAL_ACCEPTANCE_STORAGE_KEY,
      null,
    );
    if (
      !rec ||
      typeof rec.version !== 'string' ||
      typeof rec.acceptedAt !== 'string' ||
      (rec.context !== 'desktop' && rec.context !== 'hosted')
    ) {
      return null;
    }
    return rec;
  }
}
