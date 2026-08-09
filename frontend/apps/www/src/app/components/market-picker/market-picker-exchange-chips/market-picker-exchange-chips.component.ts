// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ExchangeLogoComponent } from '../../exchange-logo/exchange-logo.component';
import type { ExchangeEntry } from '../../../core/market/exchange.service';
import { toExchangeLabel } from '../../../core/market/exchange-label.util';

/** MarketPickerExchangeChipsComponent — public API. */
@Component({
  selector: 'app-market-picker-exchange-chips',
  imports: [CommonModule, ExchangeLogoComponent],
  templateUrl: './market-picker-exchange-chips.component.html',
  styleUrl: './market-picker-exchange-chips.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerExchangeChipsComponent {
  readonly exchanges = input<ExchangeEntry[]>([]);
  readonly selectedIds = input<ReadonlySet<number>>(new Set());

  readonly toggleExchange = output<number>();

  protected labelFor(exchange: ExchangeEntry): string {
    return toExchangeLabel(exchange.exchange);
  }

  protected isActive(exchangeId: number): boolean {
    return this.selectedIds().has(exchangeId);
  }

  protected onToggle(exchangeId: number): void {
    this.toggleExchange.emit(exchangeId);
  }
}
