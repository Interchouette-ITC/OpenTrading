// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { ModalComponent } from '../modal/modal.component';
import { SupportDevelopmentService } from '../../core/shell/support-development.service';
import { SupportLinksService } from '../../core/shell/support-links.service';
import type { SupportLinksConfig } from '../../core/types/support-links.types';

/** Modal listing support links from SupportLinksService config. */
@Component({
  selector: 'app-support-development',
  standalone: true,
  imports: [ModalComponent],
  templateUrl: './support-development.component.html',
  styleUrl: './support-development.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SupportDevelopmentComponent {
  protected readonly support = inject(SupportDevelopmentService);
  private readonly supportLinks = inject(SupportLinksService);

  protected readonly config = signal<SupportLinksConfig | null>(null);
  protected readonly loadError = signal<string | null>(null);

  /** Constructs the instance. */
  constructor() {
    this.supportLinks.ensureLoaded().then(
      (config) => {
        this.config.set(config);
        this.loadError.set(null);
      },
      () => {
        this.loadError.set('Could not load support options.');
      },
    );
  }

  protected directSupportOptions() {
    const config = this.config();
    return config ? this.supportLinks.directSupportOptions(config) : [];
  }

  protected hasDirectSupport(): boolean {
    const config = this.config();
    return config ? this.supportLinks.hasDirectSupport(config) : false;
  }

  protected hasPartners(): boolean {
    const config = this.config();
    return config ? this.supportLinks.hasPartners(config) : false;
  }

  protected hasThreeCommasPartner(): boolean {
    const config = this.config();
    return config ? this.supportLinks.hasThreeCommasPartner(config) : false;
  }

  protected hasKuCoinReferralPartner(): boolean {
    const config = this.config();
    return config ? this.supportLinks.hasKuCoinReferralPartner(config) : false;
  }

  protected showGitHubSponsorsLink(): boolean {
    const config = this.config();
    return config ? this.supportLinks.showGitHubSponsorsLink(config) : false;
  }

  protected showGitHubSponsorsSection(): boolean {
    const config = this.config();
    return config ? this.supportLinks.showGitHubSponsorsSection(config) : false;
  }

  protected onClose(): void {
    this.support.close();
  }

  protected openExternal(url: string): void {
    window.open(url, '_blank', 'noopener,noreferrer');
  }
}
