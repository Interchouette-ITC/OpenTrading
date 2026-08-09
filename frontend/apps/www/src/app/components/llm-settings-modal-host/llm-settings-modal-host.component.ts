// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { LlmSettingsComponent } from '../llm-settings/llm-settings.component';
import { LlmSettingsModalService } from '../../core/ai/llm-settings-modal.service';

/** LLM settings modal driven by LlmSettingsModalService. */
@Component({
  selector: 'app-llm-settings-modal-host',
  standalone: true,
  imports: [LlmSettingsComponent],
  template: `
    <app-llm-settings [isOpen]="modal.isOpen()" (closed)="modal.close()" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LlmSettingsModalHostComponent {
  protected readonly modal = inject(LlmSettingsModalService);
}
