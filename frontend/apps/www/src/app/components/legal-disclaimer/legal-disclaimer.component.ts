// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  effect,
  inject,
  viewChild,
  signal,
} from '@angular/core';
import { ModalComponent } from '../modal/modal.component';
import { LegalAcceptanceService } from '../../core/shell/legal-acceptance.service';
import { resolveBundledAssetUrl } from '../../core/constants/api.constants';

/** LegalDisclaimerComponent — public API. */
@Component({
  selector: 'app-legal-disclaimer',
  standalone: true,
  imports: [ModalComponent],
  templateUrl: './legal-disclaimer.component.html',
  styleUrl: './legal-disclaimer.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LegalDisclaimerComponent {
  protected readonly legal = inject(LegalAcceptanceService);

  protected readonly isOpen = this.legal.isOpen;
  protected readonly isReadOnly = this.legal.isReadOnly;
  protected readonly readOnlyOpen = this.legal.readOnlyOpen;
  protected readonly dismissible = computed(
    () => this.isReadOnly() || this.readOnlyOpen(),
  );
  protected readonly gateRequired = this.legal.shouldShowGate;

  protected readonly understood = signal(false);
  protected readonly loading = signal(false);
  protected readonly declined = signal(false);
  protected readonly riskText = signal('');
  protected readonly privacyText = signal('');
  protected readonly loadError = signal<string | null>(null);
  protected readonly hasScrolledToEnd = signal(false);
  protected readonly canAccept = computed(
    () => this.understood() && this.hasScrolledToEnd(),
  );
  protected readonly requiresScrollToAccept = computed(
    () => this.gateRequired() && !this.isReadOnly() && !this.readOnlyOpen(),
  );
  protected readonly contentScrollRef =
    viewChild<ElementRef<HTMLElement>>('legalContentScroll');

  private loadedRiskPath: string | null = null;
  private loadedPrivacyPath: string | null = null;

  protected readonly title = computed(() =>
    this.isReadOnly() || this.readOnlyOpen()
      ? 'Risk disclaimer and privacy notice'
      : 'Acceptance required',
  );

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.hasScrolledToEnd.set(false);
        void this.ensureLoaded();
      }
    });
    effect(() => {
      this.riskText();
      this.privacyText();
      this.loading();
      this.evaluateScrolledToEnd();
    });
  }

  protected onClose(): void {
    this.legal.close();
    this.understood.set(false);
    this.declined.set(false);
  }

  protected onAccept(): void {
    if (!this.canAccept()) {
      return;
    }
    this.legal.acceptCurrentVersion();
    this.understood.set(false);
    this.declined.set(false);
  }

  protected onDecline(): void {
    this.declined.set(true);
    if (this.legal.context() === 'desktop') {
      window.close();
    }
  }

  protected onContentScrolled(): void {
    this.evaluateScrolledToEnd();
  }

  private async ensureLoaded(): Promise<void> {
    const riskPath = this.legal.riskAssetPath;
    const privacyPath = this.legal.privacyAssetPath();
    if (
      this.loadedRiskPath === riskPath &&
      this.loadedPrivacyPath === privacyPath &&
      this.riskText().length > 0 &&
      this.privacyText().length > 0
    ) {
      return;
    }
    this.loading.set(true);
    this.loadError.set(null);
    try {
      const [riskRes, privacyRes] = await Promise.all([
        fetch(resolveBundledAssetUrl(riskPath)),
        fetch(resolveBundledAssetUrl(privacyPath)),
      ]);
      if (!riskRes.ok || !privacyRes.ok) {
        throw new Error('legal fetch failed');
      }
      const riskText = await riskRes.text();
      const privacyText = await privacyRes.text();
      this.riskText.set(riskText);
      this.privacyText.set(privacyText);
      this.loadedRiskPath = riskPath;
      this.loadedPrivacyPath = privacyPath;
    } catch {
      this.loadError.set(
        'The legal notice could not be loaded. Try refreshing the page.',
      );
    } finally {
      this.loading.set(false);
    }
  }

  private evaluateScrolledToEnd(): void {
    if (!this.requiresScrollToAccept() || this.loading()) {
      this.hasScrolledToEnd.set(false);
      return;
    }
    const container = this.contentScrollRef()?.nativeElement;
    if (!container) {
      this.hasScrolledToEnd.set(false);
      return;
    }
    const epsilon = 1;
    const reachedBottom =
      container.scrollTop + container.clientHeight >=
      container.scrollHeight - epsilon;
    this.hasScrolledToEnd.set(reachedBottom);
  }
}
