// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MarketPickerResultRowComponent } from '../market-picker-result-row/market-picker-result-row.component';
import { AssetIconComponent } from '../../asset-icon/asset-icon.component';
import { isGroupedResult } from '../../../core/market/market-picker-group.util';
import { navEntryKey } from '../../../core/market/market-picker-nav.util';
import type {
  EnrichedMarketSearchHit,
  MarketSearchResultGroup,
} from '../../../core/types/market-search.types';

/** MarketPickerResultGroupComponent — public API. */
@Component({
  selector: 'app-market-picker-result-group',
  imports: [CommonModule, MarketPickerResultRowComponent, AssetIconComponent],
  templateUrl: './market-picker-result-group.component.html',
  styleUrl: './market-picker-result-group.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerResultGroupComponent {
  readonly group = input.required<MarketSearchResultGroup>();
  readonly expanded = input(false);
  readonly activeNavKey = input<string | null>(null);
  readonly isInWatchlist =
    input.required<(symbol: string, exchangeId: number) => boolean>();

  readonly toggleExpanded = output<string>();
  readonly add = output<EnrichedMarketSearchHit>();
  readonly remove = output<EnrichedMarketSearchHit>();
  readonly rowClick = output<EnrichedMarketSearchHit>();

  protected isGrouped(): boolean {
    return isGroupedResult(this.group());
  }

  protected venueCountLabel(): string {
    const count = this.group().items.length;
    return count === 1 ? '1 venue' : `${count} venues`;
  }

  protected groupIcon(): { url: string | null | undefined; symbol: string } {
    const first = this.group().items[0];
    return {
      url: first?.base_image_url,
      symbol: this.group().base,
    };
  }

  protected onToggleHeader(): void {
    if (this.isGrouped()) {
      this.toggleExpanded.emit(this.group().key);
    }
  }

  protected headerNavKey(): string {
    return navEntryKey({
      kind: 'group',
      key: this.group().key,
      group: this.group(),
    });
  }

  protected isHeaderActive(): boolean {
    return this.activeNavKey() === this.headerNavKey();
  }

  protected rowNavKey(item: EnrichedMarketSearchHit): string {
    return navEntryKey({ kind: 'row', item, groupKey: this.group().key });
  }

  protected isRowActive(item: EnrichedMarketSearchHit): boolean {
    return this.activeNavKey() === this.rowNavKey(item);
  }
}
