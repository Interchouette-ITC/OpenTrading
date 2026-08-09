// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  input,
  output,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';

/** MarketPickerSearchBarComponent — public API. */
@Component({
  selector: 'app-market-picker-search-bar',
  imports: [CommonModule],
  templateUrl: './market-picker-search-bar.component.html',
  styleUrl: './market-picker-search-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerSearchBarComponent implements AfterViewInit {
  readonly value = input('');
  readonly loading = input(false);
  readonly resultCount = input<number | null>(null);
  readonly autofocus = input(true);

  readonly valueChange = output<string>();
  readonly clear = output<void>();

  @ViewChild('inputRef', { static: false })
  private inputRef?: ElementRef<HTMLInputElement>;

  /** Lifecycle: ngAfterViewInit. */
  ngAfterViewInit(): void {
    if (!this.autofocus()) return;
    setTimeout(() => this.inputRef?.nativeElement?.focus(), 0);
  }

  protected placeholder(): string {
    const count = this.resultCount();
    if (count !== null && count > 0) {
      return `Search markets (${count})`;
    }
    return 'Search markets…';
  }

  protected onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.valueChange.emit(target.value);
  }

  protected onClear(): void {
    this.clear.emit();
    setTimeout(() => this.inputRef?.nativeElement?.focus(), 0);
  }

  /** Focus input. */
  focusInput(): void {
    this.inputRef?.nativeElement?.focus();
  }
}
