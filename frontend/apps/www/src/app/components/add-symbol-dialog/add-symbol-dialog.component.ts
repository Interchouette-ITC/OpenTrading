// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { MarketPickerComponent } from '../market-picker/market-picker.component';
import type { MarketSearchHit } from '../../core/types/market-search.types';

/** AddSymbolDialogComponent — public API. */
@Component({
  selector: 'app-add-symbol-dialog',
  imports: [MarketPickerComponent],
  template: `
    <app-market-picker
      [watchlistItems]="watchlistItems()"
      (dialogClose)="dialogClose.emit()"
      (add)="add.emit($event)"
      (remove)="remove.emit($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddSymbolDialogComponent {
  readonly dialogClose = output<void>();
  readonly add = output<MarketSearchHit>();
  readonly remove = output<{
    symbol: string;
    exchange_id: number;
    market_type: string;
  }>();

  readonly watchlistItems = input<
    { symbol: string; exchange_id: number; exchange: string }[]
  >([]);
}
