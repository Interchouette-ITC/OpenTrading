// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';

/** MarketPickerBrowseFilterComponent — public API. */
@Component({
  selector: 'app-market-picker-browse-filter',
  imports: [CommonModule],
  templateUrl: './market-picker-browse-filter.component.html',
  styleUrl: './market-picker-browse-filter.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerBrowseFilterComponent {
  readonly value = input('');
  readonly resultCount = input<number | null>(null);

  readonly valueChange = output<string>();
  readonly clear = output<void>();

  protected onInput(event: Event): void {
    const target = event.target as HTMLInputElement;
    this.valueChange.emit(target.value);
  }

  protected onClear(): void {
    this.clear.emit();
  }

  protected countLabel(): string | null {
    const count = this.resultCount();
    if (count === null) return null;
    return count === 1 ? '1 market' : `${count} markets`;
  }
}
