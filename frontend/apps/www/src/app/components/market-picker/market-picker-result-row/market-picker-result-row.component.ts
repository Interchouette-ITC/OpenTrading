// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { toExchangeLabel } from '../../../core/market/exchange-label.util';
import { AssetIconComponent } from '../../asset-icon/asset-icon.component';
import { ExchangeLogoComponent } from '../../exchange-logo/exchange-logo.component';
import type { EnrichedMarketSearchHit } from '../../../core/types/market-search.types';

/** MarketPickerResultRowComponent — public API. */
@Component({
  selector: 'app-market-picker-result-row',
  imports: [CommonModule, AssetIconComponent, ExchangeLogoComponent],
  templateUrl: './market-picker-result-row.component.html',
  styleUrl: './market-picker-result-row.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerResultRowComponent {
  readonly item = input.required<EnrichedMarketSearchHit>();
  readonly inWatchlist = input(false);
  readonly compact = input(false);
  readonly active = input(false);
  readonly navKey = input('');

  readonly add = output<EnrichedMarketSearchHit>();
  readonly remove = output<EnrichedMarketSearchHit>();
  readonly rowClick = output<EnrichedMarketSearchHit>();

  protected exchangeLabel(): string {
    return toExchangeLabel(this.item().exchange);
  }

  protected baseName(): string | null {
    const name = this.item().base_name?.trim();
    if (!name || name.toUpperCase() === this.item().base.toUpperCase()) {
      return null;
    }
    return name;
  }

  protected onRowClick(): void {
    this.rowClick.emit(this.item());
  }

  protected onToggle(event: Event): void {
    event.stopPropagation();
    if (this.inWatchlist()) {
      this.remove.emit(this.item());
    } else {
      this.add.emit(this.item());
    }
  }
}
