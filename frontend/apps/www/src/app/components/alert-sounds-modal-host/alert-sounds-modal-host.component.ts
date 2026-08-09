// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AlertSoundsComponent } from '../alert-sounds/alert-sounds.component';
import { AlertSoundsModalService } from '../../core/alerts/alert-sounds-modal.service';

/** Display alert sounds modal driven by AlertSoundsModalService. */
@Component({
  selector: 'app-alert-sounds-modal-host',
  standalone: true,
  imports: [AlertSoundsComponent],
  template: `
    <app-alert-sounds [isOpen]="modal.isOpen()" (closed)="modal.close()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertSoundsModalHostComponent {
  protected readonly modal = inject(AlertSoundsModalService);
}
