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

/** MarketPickerExchangeGridComponent — public API. */
@Component({
  selector: 'app-market-picker-exchange-grid',
  imports: [CommonModule, ExchangeLogoComponent],
  templateUrl: './market-picker-exchange-grid.component.html',
  styleUrl: './market-picker-exchange-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerExchangeGridComponent {
  readonly exchanges = input<ExchangeEntry[]>([]);
  readonly selectedId = input<number | null>(null);

  readonly selectExchange = output<number>();

  protected labelFor(exchange: ExchangeEntry): string {
    return toExchangeLabel(exchange.exchange);
  }

  protected isActive(exchangeId: number): boolean {
    return this.selectedId() === exchangeId;
  }

  protected onSelect(exchangeId: number): void {
    this.selectExchange.emit(exchangeId);
  }
}
