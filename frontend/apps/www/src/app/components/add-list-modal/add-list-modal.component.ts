// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  effect,
  ViewChild,
  ElementRef,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ModalComponent } from '../modal/modal.component';

/** AddListModalComponent — public API. */
@Component({
  selector: 'app-add-list-modal',
  standalone: true,
  imports: [CommonModule, ModalComponent],
  templateUrl: './add-list-modal.component.html',
  styleUrl: './add-list-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddListModalComponent {
  readonly isOpen = input.required<boolean>();
  readonly listSubmit = output<string>();
  readonly closed = output<void>();

  protected readonly listName = signal('');

  @ViewChild('listNameInput', { static: false })
  private listNameInputRef?: ElementRef<HTMLInputElement>;

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      if (this.isOpen()) {
        this.listName.set('');
        setTimeout(() => this.listNameInputRef?.nativeElement?.focus(), 0);
      }
    });
  }

  protected onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.listName.set(input?.value ?? '');
  }

  protected onCancel(): void {
    this.closed.emit();
  }

  protected onSubmit(): void {
    const raw = this.listName().trim();
    this.listSubmit.emit(raw || '');
  }

  protected onModalClose(): void {
    this.listName.set('');
    this.closed.emit();
  }
}
