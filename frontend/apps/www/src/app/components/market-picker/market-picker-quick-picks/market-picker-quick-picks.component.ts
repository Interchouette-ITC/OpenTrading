// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AssetIconComponent } from '../../asset-icon/asset-icon.component';
import { ExchangeLogoComponent } from '../../exchange-logo/exchange-logo.component';
import { MARKET_PICKER_POPULAR_LIMIT } from '../../../core/constants/market-picker.constants';
import type { EnrichedMarketSearchHit } from '../../../core/types/market-search.types';
import { toExchangeLabel } from '../../../core/market/exchange-label.util';

/** MarketPickerQuickPicksComponent — public API. */
@Component({
  selector: 'app-market-picker-quick-picks',
  imports: [CommonModule, AssetIconComponent, ExchangeLogoComponent],
  templateUrl: './market-picker-quick-picks.component.html',
  styleUrl: './market-picker-quick-picks.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerQuickPicksComponent {
  readonly popular = input<EnrichedMarketSearchHit[]>([]);
  readonly popularLoading = input(false);
  readonly recents = input<EnrichedMarketSearchHit[]>([]);
  readonly isInWatchlist =
    input.required<(symbol: string, exchangeId: number) => boolean>();

  readonly addPopular = output<EnrichedMarketSearchHit>();
  readonly addRecent = output<EnrichedMarketSearchHit>();

  protected readonly popularSkeletonSlots = Array.from(
    { length: MARKET_PICKER_POPULAR_LIMIT },
    (_, index) => index,
  );

  protected exchangeLabel(exchange: string): string {
    return toExchangeLabel(exchange);
  }
}
