// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AppSettingsComponent } from '../app-settings/app-settings.component';
import { AppSettingsModalService } from '../../core/shell/app-settings-modal.service';

/** Display settings modal driven by AppSettingsModalService. */
@Component({
  selector: 'app-app-settings-modal-host',
  standalone: true,
  imports: [AppSettingsComponent],
  template: `
    <app-app-settings [isOpen]="modal.isOpen()" (closed)="modal.close()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppSettingsModalHostComponent {
  protected readonly modal = inject(AppSettingsModalService);
}
