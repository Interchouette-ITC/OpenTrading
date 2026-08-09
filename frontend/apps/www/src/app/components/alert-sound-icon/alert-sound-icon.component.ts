// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { CommonModule } from '@angular/common';

/** AlertSoundIconComponent — public API. */
@Component({
  selector: 'app-alert-sound-icon',
  imports: [CommonModule],
  template: `
    <span
      class="alert-sound-icon"
      [class]="iconClass()"
      aria-hidden="true"
    ></span>
  `,
  styles: `
    .alert-sound-icon {
      display: inline-block;
      flex-shrink: 0;
      width: 1rem;
      height: 1rem;
      color: var(--app-text-muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertSoundIconComponent {
  readonly iconId = input.required<string>();

  protected readonly iconClass = computed(
    () => `svg-icon--sound-${this.iconId()}`,
  );
}
