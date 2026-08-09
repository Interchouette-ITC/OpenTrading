// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import type { WatchlistItem } from '../../core/market/watchlist.service';
import {
  normalizeMarketType,
  type MarketType,
} from '../../core/market/market-type.util';
import {
  getPriceSegments,
  computePriceDirection,
} from '../../core/chart/indicators/price-segments.util';
import { PriceSegmentsComponent } from '../price-segments/price-segments.component';
import {
  formatPrice,
  formatPriceDisplay,
  formatChange,
  isChangeNegative,
  isChangePositive,
} from '../../core/shell/number-format.util';
import { AssetIconComponent } from '../asset-icon/asset-icon.component';
import { symbolToBase } from '../../core/market/asset-name.util';
import { toExchangeLabel } from '../../core/market/exchange-label.util';

/** WatchlistItemComponent — public API. */
@Component({
  selector: 'app-watchlist-item',
  imports: [CommonModule, PriceSegmentsComponent, AssetIconComponent],
  templateUrl: './watchlist-item.component.html',
  styleUrl: './watchlist-item.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.selected]': 'isSelected()',
  },
})
export class WatchlistItemComponent {
  readonly item = input.required<WatchlistItem>();
  readonly isSelected = input<boolean>(false);
  readonly listColorIndex = input<number>(0);
  readonly remove = output<{
    symbol: string;
    exchange_id: number;
    market_type: MarketType;
  }>();
  readonly itemSelect = output<{
    symbol: string;
    exchange_id: number;
    market_type: MarketType;
  }>();

  protected readonly baseSymbol = computed(() =>
    symbolToBase(this.item().symbol),
  );

  protected readonly toExchangeLabel = toExchangeLabel;

  protected readonly flagColorClass = computed(() => {
    const index = this.listColorIndex();
    return {
      'watchlist-row__flag--color-0': index === 0,
      'watchlist-row__flag--color-1': index === 1,
      'watchlist-row__flag--color-2': index === 2,
      'watchlist-row__flag--color-3': index === 3,
      'watchlist-row__flag--color-4': index === 4,
    };
  });

  protected readonly changeClass = computed(() => {
    const change = this.item().changePercentMidnight;
    if (change === undefined) return 'neutral';
    if (change > 0) return 'positive';
    if (change < 0) return 'negative';
    return 'neutral';
  });

  protected readonly formattedPrice = computed(() => {
    const it = this.item();
    if (it.price === 0 && it.priceDisplay == null) return '–';
    return it.priceDisplay != null
      ? formatPriceDisplay(it.priceDisplay)
      : formatPrice(it.price);
  });

  /** Segments for last price: shared util + direction helper; only changed digits colored. */
  protected readonly lastPriceSegments = computed(() => {
    const it = this.item();
    if (it.price === 0 && it.priceDisplay == null)
      return [{ text: '–', changed: false }];
    const trend =
      it.changeMidnight ??
      it.changeRolling24h ??
      it.changePercentMidnight ??
      it.changePercentRolling24h;
    return getPriceSegments(
      it.price,
      it.previousPrice,
      computePriceDirection(it.price, it.previousPrice, trend ?? undefined),
      it.priceDisplay,
    );
  });

  protected readonly formattedChange = computed(() => {
    const it = this.item();
    if (it.price === 0) return '–';
    const change = it.changeMidnight;
    return change === undefined ? '–' : formatChange(change);
  });

  protected readonly formattedChangePercent = computed(() => {
    const it = this.item();
    if (it.price === 0) return '–';
    const change = it.changePercentMidnight;
    return change === undefined ? '–' : formatChange(change, true);
  });

  protected readonly formattedChangeRolling = computed(() => {
    const it = this.item();
    if (it.price === 0) return '–';
    const change = it.changeRolling24h;
    return change === undefined ? '–' : formatChange(change);
  });

  protected readonly formattedChangePercentRolling = computed(() => {
    const it = this.item();
    if (it.price === 0) return '–';
    const change = it.changePercentRolling24h;
    return change === undefined ? '–' : formatChange(change, true);
  });

  protected readonly isChangePositive = isChangePositive;
  protected readonly isChangeNegative = isChangeNegative;

  protected readonly hasRollingChg = computed(
    () => this.item().changeRolling24h !== undefined,
  );
  protected readonly hasRollingChgPct = computed(
    () => this.item().changePercentRolling24h !== undefined,
  );
  protected readonly hasMidnightChg = computed(
    () => this.item().changeMidnight !== undefined,
  );
  protected readonly hasMidnightChgPct = computed(
    () => this.item().changePercentMidnight !== undefined,
  );

  protected onRemove(event: Event): void {
    event.stopPropagation();
    const it = this.item();
    this.remove.emit({
      symbol: it.symbol,
      exchange_id: it.exchange_id,
      market_type: normalizeMarketType(it.market_type),
    });
  }

  protected onClick(): void {
    const it = this.item();
    this.itemSelect.emit({
      symbol: it.symbol,
      exchange_id: it.exchange_id,
      market_type: normalizeMarketType(it.market_type),
    });
  }
}
