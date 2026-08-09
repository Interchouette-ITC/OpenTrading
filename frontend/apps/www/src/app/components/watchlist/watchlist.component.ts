// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  signal,
  input,
  inject,
  OnInit,
  computed,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { WatchlistItemComponent } from '../watchlist-item/watchlist-item.component';
import { AddSymbolDialogComponent } from '../add-symbol-dialog/add-symbol-dialog.component';
import { WatchlistService } from '../../core/market/watchlist.service';
import {
  loadSortFromStorage,
  saveSortToStorage,
  sortItems,
  type SortColumn,
  type SortDirection,
  type SortState,
} from '../../core/market/watchlist-sort.util';

import { WATCHLIST_COLORS } from '../../core/constants/colors';
import type { MarketSearchHit } from '../../core/types/market-search.types';

import {
  DEFAULT_MARKET_TYPE,
  normalizeMarketType,
  type MarketType,
} from '../../core/market/market-type.util';

/** Emitted when a symbol is selected; payload is symbol, exchange, and market type. */
export interface SymbolSelectedEvent {
  symbol: string;
  exchangeId: number;
  exchange: string;
  marketType: MarketType;
}

/** Minimal selection shape so watchlist can highlight the row that matches sidebar/storage. */
export interface CurrentSelection {
  symbol: string;
  exchangeId: number;
  marketType?: MarketType;
}

/** WatchlistComponent — public API. */
@Component({
  selector: 'app-watchlist',
  imports: [CommonModule, WatchlistItemComponent, AddSymbolDialogComponent],
  templateUrl: './watchlist.component.html',
  styleUrl: './watchlist.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WatchlistComponent implements OnInit {
  private readonly watchlistService = inject(WatchlistService);
  private readonly destroyRef = inject(DestroyRef);

  readonly symbolSelected = output<SymbolSelectedEvent>();
  readonly addListRequested = output<void>();

  /** When set (e.g. from sidebar/localStorage), the matching row is shown as selected. */
  readonly currentSelection = input<CurrentSelection | null>(null);

  protected readonly showAddDialog = signal(false);
  protected readonly selectedItemKey = signal<string | null>(null);
  protected readonly isLoading = this.watchlistService.isLoading;
  protected readonly error = this.watchlistService.errorState;
  protected readonly items = this.watchlistService.currentListItems;
  protected readonly isEmpty = this.watchlistService.isEmpty;
  protected readonly activeListId = this.watchlistService.currentActiveListId;
  protected readonly lists = this.watchlistService.watchlistLists;

  protected readonly WATCHLIST_COLORS = WATCHLIST_COLORS;
  protected readonly normalizeMarketType = normalizeMarketType;

  private readonly sortState = signal<SortState>(loadSortFromStorage());

  protected readonly sortedItems = computed(() => {
    const items = this.items();
    const sort = this.sortState();
    return sortItems(items, sort.column, sort.direction);
  });

  protected readonly currentListColorIndex = computed(() => {
    const activeId = this.activeListId();
    if (activeId === null) {
      return 0;
    }
    const list = this.lists().find((l) => l.id === activeId);
    return list?.color_index ?? 0;
  });

  /** Lifecycle: ngOnInit. */
  ngOnInit(): void {
    this.watchlistService.ensureInitialized();
  }

  /** Loads watchlist. */
  loadWatchlist(): void {
    this.watchlistService
      .getWatchlist()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          /* items updated via service signals */
        },
        error: () => {
          /* service exposes error via errorState signal */
        },
      });
  }

  protected onAddSymbol(): void {
    this.openAddDialog();
  }

  /** Called from sidebar header "Add symbol" button. */
  openAddDialog(): void {
    if (this.lists().length === 0) {
      this.addListRequested.emit();
      return;
    }
    this.showAddDialog.set(true);
  }

  protected onDialogClose(): void {
    this.showAddDialog.set(false);
  }

  protected onSymbolAdded(payload: MarketSearchHit): void {
    const activeId = this.activeListId();
    if (activeId === null) {
      return;
    }
    this.watchlistService
      .addSymbol(
        activeId,
        payload.symbol,
        payload.exchange_id,
        normalizeMarketType(payload.market_type),
      )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => this.loadWatchlist(),
        error: () => {
          /* service exposes error via errorState signal */
        },
      });
  }

  protected getItemKey(
    symbol: string,
    exchangeId: number,
    marketType: MarketType = DEFAULT_MARKET_TYPE,
  ): string {
    return `${symbol}:${exchangeId}:${marketType}`;
  }

  protected onRemoveSymbol(
    symbol: string,
    exchangeId: number,
    marketType: MarketType = DEFAULT_MARKET_TYPE,
  ): void {
    const activeId = this.activeListId();
    if (activeId === null) {
      return;
    }
    this.watchlistService
      .removeSymbol(activeId, symbol, exchangeId, marketType)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          const itemKey = this.getItemKey(symbol, exchangeId, marketType);
          if (this.selectedItemKey() === itemKey) {
            this.selectedItemKey.set(null);
          }
          this.loadWatchlist();
        },
        error: () => {
          /* service exposes error via errorState signal */
        },
      });
  }

  protected onItemSelected(
    symbol: string,
    exchangeId: number,
    marketType: MarketType = DEFAULT_MARKET_TYPE,
  ): void {
    const itemKey = this.getItemKey(symbol, exchangeId, marketType);
    this.selectedItemKey.set(itemKey);
    const item = this.sortedItems().find(
      (i) =>
        i.symbol === symbol &&
        i.exchange_id === exchangeId &&
        normalizeMarketType(i.market_type) === marketType,
    );
    this.symbolSelected.emit({
      symbol,
      exchangeId,
      exchange: item?.exchange ?? '',
      marketType,
    });
  }

  protected isItemSelected(
    symbol: string,
    exchangeId: number,
    marketType: MarketType = DEFAULT_MARKET_TYPE,
  ): boolean {
    const itemKey = this.getItemKey(symbol, exchangeId, marketType);
    if (this.selectedItemKey() === itemKey) return true;
    const sel = this.currentSelection();
    return (
      sel != null &&
      sel.symbol === symbol &&
      sel.exchangeId === exchangeId &&
      normalizeMarketType(sel.marketType) === marketType
    );
  }

  protected onSortClick(column: SortColumn): void {
    const current = this.sortState();
    const newDirection: SortDirection =
      current.column === column && current.direction === 'asc' ? 'desc' : 'asc';
    const newState: SortState = { column, direction: newDirection };
    this.sortState.set(newState);
    saveSortToStorage(newState);
  }

  protected getSortDirection(column: SortColumn): SortDirection | null {
    const sort = this.sortState();
    return sort.column === column ? sort.direction : null;
  }

  protected isSortColumn(column: SortColumn): boolean {
    return this.sortState().column === column;
  }
}
