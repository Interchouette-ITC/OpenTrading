// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import type { ExchangeEntry } from '../../../core/market/exchange.service';
import { toExchangeLabel } from '../../../core/market/exchange-label.util';

/** MarketPickerTagsComponent — public API. */
@Component({
  selector: 'app-market-picker-tags',
  imports: [CommonModule],
  templateUrl: './market-picker-tags.component.html',
  styleUrl: './market-picker-tags.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerTagsComponent {
  readonly exchanges = input<ExchangeEntry[]>([]);
  readonly selectedExchangeIds = input<ReadonlySet<number>>(new Set());

  readonly clearExchange = output<number>();

  protected readonly activeExchangeTags = computed(() => {
    const ids = this.selectedExchangeIds();
    const list = this.exchanges();
    return list.filter((entry) => ids.has(entry.exchange_id));
  });

  protected labelFor(exchange: ExchangeEntry): string {
    return toExchangeLabel(exchange.exchange);
  }

  protected onClear(exchangeId: number): void {
    this.clearExchange.emit(exchangeId);
  }
}
