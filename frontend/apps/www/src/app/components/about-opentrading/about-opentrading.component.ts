// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { ModalComponent } from '../modal/modal.component';
import { AboutOpenTradingService } from '../../core/shell/about-opentrading.service';
import { SupportDevelopmentService } from '../../core/shell/support-development.service';
import { SupportLinksService } from '../../core/shell/support-links.service';
import { LegalAcceptanceService } from '../../core/shell/legal-acceptance.service';
import { LEGAL_VERSION } from '../../core/constants/legal.constants';
import { APP_VERSION } from '../../core/app-version';
import { environment } from '../../../environments/environment';
import { deploymentContextLabel } from '../../core/shell/deployment-context.util';

/** Modal bound to AboutOpenTradingService open state. */
@Component({
  selector: 'app-about-opentrading',
  standalone: true,
  imports: [ModalComponent],
  templateUrl: './about-opentrading.component.html',
  styleUrl: './about-opentrading.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutOpenTradingComponent {
  protected readonly about = inject(AboutOpenTradingService);
  private readonly supportDevelopment = inject(SupportDevelopmentService);
  private readonly supportLinks = inject(SupportLinksService);
  private readonly legalContext = inject(LegalAcceptanceService).context;

  protected readonly supportMenuVisible = signal(false);

  /** Constructs the instance. */
  constructor() {
    void this.supportLinks.ensureLoaded().then((config) => {
      this.supportMenuVisible.set(this.supportLinks.isMenuVisible(config));
    });
  }

  protected readonly appVersion = APP_VERSION;
  protected readonly license = 'BUSL-1.1';
  protected readonly legalVersion = LEGAL_VERSION;

  protected readonly deploymentContext = computed(() =>
    deploymentContextLabel(this.legalContext()),
  );

  protected readonly buildMode = computed(() =>
    environment.production ? 'Production' : 'Development',
  );

  protected openSupportDevelopment(): void {
    this.about.close();
    this.supportDevelopment.open();
  }
}
