// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  ChangeDetectionStrategy,
  ViewEncapsulation,
  input,
  output,
  HostListener,
} from '@angular/core';
import { CommonModule } from '@angular/common';

/** ModalComponent — public API. */
@Component({
  selector: 'app-modal',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './modal.component.html',
  styleUrl: './modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class ModalComponent {
  readonly isOpen = input.required<boolean>();
  readonly title = input.required<string>();
  readonly titleId = input<string>('app-modal-title');
  readonly fullscreen = input<boolean>(false);
  readonly dialogSize = input<'default' | 'large'>('default');
  readonly dismissible = input<boolean>(true);
  readonly closed = output<void>();

  /** Handles escape. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen() && this.dismissible()) {
      this.emitClose();
    }
  }

  /** Handles outer click. */
  onOuterClick(event: Event): void {
    if (this.dismissible() && event.target === event.currentTarget) {
      this.emitClose();
    }
  }

  /** Handles close button. */
  onCloseButton(): void {
    if (this.dismissible()) {
      this.emitClose();
    }
  }

  private emitClose(): void {
    this.closed.emit();
  }
}
