// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  input,
  OnDestroy,
  OnInit,
  output,
  signal,
  ViewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of } from 'rxjs';
import { debounceTime, switchMap, tap } from 'rxjs/operators';
import { ModalComponent } from '../modal/modal.component';
import { MarketPickerSearchBarComponent } from './market-picker-search-bar/market-picker-search-bar.component';
import { MarketPickerQuotePillsComponent } from './market-picker-quote-pills/market-picker-quote-pills.component';
import { MarketPickerExchangeChipsComponent } from './market-picker-exchange-chips/market-picker-exchange-chips.component';
import { MarketPickerTagsComponent } from './market-picker-tags/market-picker-tags.component';
import { MarketPickerQuickPicksComponent } from './market-picker-quick-picks/market-picker-quick-picks.component';
import { MarketPickerBrowseFilterComponent } from './market-picker-browse-filter/market-picker-browse-filter.component';
import { MarketPickerExchangeGridComponent } from './market-picker-exchange-grid/market-picker-exchange-grid.component';
import { MarketPickerResultGroupComponent } from './market-picker-result-group/market-picker-result-group.component';
import { MarketPickerResultRowComponent } from './market-picker-result-row/market-picker-result-row.component';
import { MarketPickerSkeletonComponent } from './market-picker-skeleton/market-picker-skeleton.component';
import { MarketSearchService } from '../../core/market/market-search.service';
import { ExchangeService } from '../../core/market/exchange.service';
import { MarketPickerRecentsService } from '../../core/market/market-picker-recents.service';
import { MarketPickerPreferencesService } from '../../core/market/market-picker-preferences.service';
import { MarketPickerPopularCacheService } from '../../core/market/market-picker-popular-cache.service';
import { AssetImageCacheService } from '../../core/market/asset-image-cache.service';
import {
  MIN_SYMBOL_SEARCH_LENGTH,
  SYMBOL_SEARCH_DEBOUNCE_MS,
} from '../../core/constants/api.constants';
import {
  MARKET_PICKER_BROWSE_FILTERED_LIMIT,
  MARKET_PICKER_BROWSE_LIMIT,
  MARKET_PICKER_DEFAULT_SPOT_QUOTE,
  MARKET_PICKER_PERPETUAL_QUOTES,
  MARKET_PICKER_POPULAR_LIMIT,
  MARKET_PICKER_TABS,
  MarketPickerTab,
  QuoteCurrency,
} from '../../core/constants/market-picker.constants';
import {
  enrichMarketSearchHit,
  filterMarketSearchHits,
  singleExchangeIdForApi,
} from '../../core/market/market-picker-filter.util';
import { groupMarketSearchHits } from '../../core/market/market-picker-group.util';
import {
  exchangeLabelsForIds,
  exchangesForMarketType,
  primaryMarketTypeForExchange,
} from '../../core/market/market-picker-exchange.util';
import {
  browseMarketKindLabel,
  defaultQuoteForTab,
  defaultQuoteForMarketType,
  effectiveQuoteForTab,
  isBrowseMarketTab,
  isSpotBrowseTab,
  marketTypeForTab,
} from '../../core/market/market-picker-quote.util';
import {
  buildMarketPickerNavEntries,
  navEntryKey,
  type MarketPickerNavEntry,
} from '../../core/market/market-picker-nav.util';
import { toExchangeLabel } from '../../core/market/exchange-label.util';
import type {
  EnrichedMarketSearchHit,
  MarketSearchHit,
  MarketSearchResultGroup,
} from '../../core/types/market-search.types';
import {
  MarketType,
  normalizeMarketType,
} from '../../core/market/market-type.util';

/** MarketPickerComponent — public API. */
@Component({
  selector: 'app-market-picker',
  imports: [
    CommonModule,
    ModalComponent,
    MarketPickerSearchBarComponent,
    MarketPickerQuotePillsComponent,
    MarketPickerExchangeChipsComponent,
    MarketPickerTagsComponent,
    MarketPickerQuickPicksComponent,
    MarketPickerBrowseFilterComponent,
    MarketPickerExchangeGridComponent,
    MarketPickerResultGroupComponent,
    MarketPickerResultRowComponent,
    MarketPickerSkeletonComponent,
  ],
  templateUrl: './market-picker.component.html',
  styleUrl: './market-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MarketPickerComponent implements OnInit, OnDestroy, AfterViewInit {
  readonly watchlistItems = input<
    { symbol: string; exchange_id: number; exchange: string }[]
  >([]);

  readonly dialogClose = output<void>();
  readonly add = output<MarketSearchHit>();
  readonly remove = output<{
    symbol: string;
    exchange_id: number;
    market_type: string;
  }>();

  private readonly marketSearchService = inject(MarketSearchService);
  private readonly exchangeService = inject(ExchangeService);
  private readonly recentsService = inject(MarketPickerRecentsService);
  private readonly preferencesService = inject(MarketPickerPreferencesService);
  private readonly popularCache = inject(MarketPickerPopularCacheService);
  private readonly assetImageCache = inject(AssetImageCacheService);
  private readonly refresh$ = new Subject<void>();

  @ViewChild('resultsList', { static: false })
  private resultsListRef?: ElementRef<HTMLUListElement>;

  @ViewChild(MarketPickerSearchBarComponent, { static: false })
  private searchBarRef?: MarketPickerSearchBarComponent;

  protected readonly tabs = MARKET_PICKER_TABS;
  protected readonly MarketPickerTab = MarketPickerTab;
  protected readonly browseDefaultLimit = MARKET_PICKER_BROWSE_LIMIT;
  protected readonly activeTab = signal<MarketPickerTab>(
    MarketPickerTab.Search,
  );
  protected readonly searchQuery = signal('');
  protected readonly browseFilter = signal('');
  protected readonly rawResults = signal<EnrichedMarketSearchHit[]>([]);
  protected readonly searchLoading = signal(false);
  protected readonly searchError = signal<string | null>(null);
  protected readonly selectedQuote = signal<QuoteCurrency | null>(null);
  protected readonly selectedExchangeIds = signal<Set<number>>(new Set());
  protected readonly browseExchangeId = signal<number | null>(null);
  protected readonly expandedGroups = signal<Set<string>>(new Set());
  protected readonly recents = signal<EnrichedMarketSearchHit[]>([]);
  protected readonly popular = signal<EnrichedMarketSearchHit[]>([]);
  protected readonly popularLoading = signal(false);
  protected readonly flatList = signal(false);
  protected readonly activeNavIndex = signal(0);

  protected readonly exchanges = computed(
    () => this.exchangeService.exchanges() ?? [],
  );

  protected readonly chipExchanges = computed(() => {
    const marketType = marketTypeForTab(this.activeTab());
    if (marketType === null) {
      return this.exchanges();
    }
    return exchangesForMarketType(this.exchanges(), marketType);
  });

  protected readonly showAllQuoteOption = computed(
    () => !isBrowseMarketTab(this.activeTab()),
  );

  protected readonly quotePillOptions = computed(
    (): readonly QuoteCurrency[] | null => {
      if (this.activeTab() === MarketPickerTab.Perpetuals) {
        return MARKET_PICKER_PERPETUAL_QUOTES;
      }
      return null;
    },
  );

  protected readonly browseScopeLabel = computed(() => {
    if (!isBrowseMarketTab(this.activeTab())) {
      return null;
    }
    const tab = this.activeTab();
    const quoteLabel = effectiveQuoteForTab(tab, this.selectedQuote());
    const selected = this.selectedExchangeIds();
    let exchangePart = 'All exchanges';
    if (selected.size === 1) {
      const labels = exchangeLabelsForIds(this.chipExchanges(), selected);
      exchangePart = labels[0] ?? '1 exchange';
    } else if (selected.size > 1) {
      exchangePart = `${selected.size} exchanges`;
    }
    const marketLabel = browseMarketKindLabel(tab);
    const filter = this.browseFilter().trim();
    const parts = [exchangePart, quoteLabel, marketLabel].filter(Boolean);
    const scope = parts.join(' · ');
    if (filter) {
      return `${scope} · prefix “${filter.toUpperCase()}”`;
    }
    return scope;
  });

  protected readonly browseListCapHint = computed(() => {
    if (!isBrowseMarketTab(this.activeTab()) || this.searchLoading()) {
      return null;
    }
    if (this.browseFilter().trim()) {
      return null;
    }
    if (this.filteredResults().length < MARKET_PICKER_BROWSE_LIMIT) {
      return null;
    }
    return `Showing the first ${MARKET_PICKER_BROWSE_LIMIT} markets (A→Z). Type a symbol prefix (e.g. BTC) in the filter to search the full list.`;
  });

  protected readonly isInWatchlist = computed(() => {
    const items = this.watchlistItems();
    return (symbol: string, exchangeId: number) =>
      items.some(
        (item) => item.symbol === symbol && item.exchange_id === exchangeId,
      );
  });

  protected readonly filteredResults = computed(() =>
    filterMarketSearchHits(this.rawResults(), {
      quote: null,
      exchangeIds: this.needsClientExchangeFilter()
        ? this.selectedExchangeIds()
        : new Set(),
    }),
  );

  protected readonly displayResults = computed(() => this.filteredResults());

  protected readonly groupedResults = computed(() =>
    groupMarketSearchHits(this.displayResults()),
  );

  protected readonly useFlatDisplay = computed(
    () =>
      isBrowseMarketTab(this.activeTab()) ||
      (this.flatList() && this.activeTab() === MarketPickerTab.Search),
  );

  protected readonly displayGroups = computed((): MarketSearchResultGroup[] =>
    this.groupedResults(),
  );

  protected readonly navigableEntries = computed(() =>
    buildMarketPickerNavEntries(
      this.displayGroups(),
      this.expandedGroups(),
      this.useFlatDisplay(),
      this.displayResults(),
    ),
  );

  protected readonly activeNavKey = computed(() => {
    const entry = this.navigableEntries()[this.activeNavIndex()];
    return entry ? navEntryKey(entry) : null;
  });

  protected readonly showResults = computed(() => {
    if (this.searchLoading()) {
      return false;
    }
    const tab = this.activeTab();
    if (tab === MarketPickerTab.Search) {
      return this.searchQuery().trim().length >= MIN_SYMBOL_SEARCH_LENGTH;
    }
    if (tab === MarketPickerTab.Exchanges) {
      return this.browseExchangeId() !== null;
    }
    if (tab === MarketPickerTab.Perpetuals || tab === MarketPickerTab.Spot) {
      return true;
    }
    return this.selectedQuote() !== null;
  });

  protected readonly showResultsPanel = computed(() => {
    const tab = this.activeTab();
    if (tab === MarketPickerTab.Search) {
      return (
        this.searchQuery().trim().length >= MIN_SYMBOL_SEARCH_LENGTH ||
        this.searchLoading()
      );
    }
    if (tab === MarketPickerTab.Exchanges) {
      return this.browseExchangeId() !== null;
    }
    if (tab === MarketPickerTab.Perpetuals || tab === MarketPickerTab.Spot) {
      return true;
    }
    return this.selectedQuote() !== null;
  });

  protected readonly showBrowseFilter = computed(() =>
    isBrowseMarketTab(this.activeTab()),
  );

  protected readonly showEmptyState = computed(() => {
    if (!this.showResults() || this.searchLoading()) {
      return false;
    }
    if (this.searchError()) {
      return true;
    }
    if (this.filteredResults().length === 0) {
      return true;
    }
    if (
      isBrowseMarketTab(this.activeTab()) &&
      this.browseFilter().trim().length > 0 &&
      this.filteredResults().length === 0
    ) {
      return true;
    }
    return false;
  });

  protected readonly hasVisibleResults = computed(
    () => this.displayResults().length > 0,
  );

  protected readonly showQuickPicks = computed(() => {
    if (this.activeTab() !== MarketPickerTab.Search) {
      return false;
    }
    return this.searchQuery().trim().length < MIN_SYMBOL_SEARCH_LENGTH;
  });

  protected readonly browseExchangeLabel = computed(() => {
    const id = this.browseExchangeId();
    if (id === null) return null;
    return toExchangeLabel(this.exchangeService.getLabel(id));
  });

  /** Label when exactly one exchange chip is active on Search (matches chip UI and API filter). */
  protected readonly selectedExchangeFilterLabel = computed(() => {
    const selected = this.selectedExchangeIds();
    if (selected.size !== 1) {
      return null;
    }
    const [exchangeId] = selected;
    return toExchangeLabel(this.exchangeService.getLabel(exchangeId));
  });

  protected readonly resultCountAnnouncement = computed(() => {
    if (this.searchLoading()) {
      return 'Loading markets';
    }
    if (!this.showResultsPanel()) {
      return '';
    }
    const count = this.displayResults().length;
    if (count === 0 && this.showEmptyState()) {
      return this.searchError() ?? 'No pairs found';
    }
    if (count > 0) {
      return `${count} result${count === 1 ? '' : 's'}`;
    }
    return '';
  });

  protected readonly emptyStateMessage = computed(() => {
    const error = this.searchError();
    if (error) {
      return error;
    }
    if (
      isBrowseMarketTab(this.activeTab()) &&
      this.browseFilter().trim().length > 0 &&
      this.filteredResults().length === 0
    ) {
      return 'No markets match that prefix. Try BTC for Bitcoin, or clear the filter.';
    }
    switch (this.activeTab()) {
      case MarketPickerTab.Exchanges:
        return 'No pairs found on this exchange. Try another query or quote filter.';
      case MarketPickerTab.Quotes:
        return 'No pairs found for this quote. Try another quote or clear exchange filters.';
      case MarketPickerTab.Spot:
        return 'No spot markets found. Try another quote or exchange filter.';
      case MarketPickerTab.Perpetuals:
        return 'No perpetual markets found. Try another quote or exchange filter.';
      default:
        return 'No pairs found. Try another query or adjust your filters.';
    }
  });

  protected readonly resultsAriaLabel = computed(() => {
    switch (this.activeTab()) {
      case MarketPickerTab.Exchanges:
        return 'Exchange browse results';
      case MarketPickerTab.Quotes:
        return 'Quote browse results';
      case MarketPickerTab.Spot:
        return 'Spot market results';
      case MarketPickerTab.Perpetuals:
        return 'Perpetual market results';
      default:
        return 'Search results';
    }
  });

  private fetchSub = this.refresh$
    .pipe(
      debounceTime(SYMBOL_SEARCH_DEBOUNCE_MS),
      switchMap(() => {
        const request = this.buildFetchRequest();
        if (!request) {
          this.rawResults.set([]);
          this.searchLoading.set(false);
          return of([] as MarketSearchHit[]);
        }
        this.searchLoading.set(true);
        this.searchError.set(null);
        return request.pipe(
          tap({
            error: (error: unknown) => {
              this.searchLoading.set(false);
              this.searchError.set(this.formatSearchError(error));
            },
          }),
        );
      }),
    )
    .subscribe({
      next: (results) => {
        const enriched = results.map(enrichMarketSearchHit);
        this.cacheAssetImages(enriched);
        this.rawResults.set(enriched);
        this.searchLoading.set(false);
        this.searchError.set(null);
        this.activeNavIndex.set(0);
        this.autoExpandGroups(enriched);
      },
      error: (error: unknown) => {
        this.rawResults.set([]);
        this.searchLoading.set(false);
        this.searchError.set(this.formatSearchError(error));
        this.activeNavIndex.set(0);
      },
    });

  /** Lifecycle: ngOnInit. */
  ngOnInit(): void {
    this.flatList.set(this.preferencesService.loadFlatList());
    void this.exchangeService.load();
    const recentHits = this.recentsService.load();
    this.cacheAssetImages(recentHits);
    this.recents.set(recentHits.map(enrichMarketSearchHit));
    this.loadPopular();
  }

  private loadPopular(): void {
    const quote = this.selectedQuote() ?? MARKET_PICKER_DEFAULT_SPOT_QUOTE;
    const cached = this.popularCache.load(quote);
    this.popularLoading.set(true);
    this.marketSearchService
      .popular({
        quote,
        limit: MARKET_PICKER_POPULAR_LIMIT,
        marketType: MarketType.Spot,
      })
      .subscribe({
        next: (hits) => {
          const enriched = hits.map(enrichMarketSearchHit);
          this.cacheAssetImages(hits);
          this.popular.set(enriched);
          this.popularLoading.set(false);
          this.popularCache.save(quote, hits);
        },
        error: () => {
          if (cached.length > 0) {
            this.cacheAssetImages(cached);
            this.popular.set(cached.map(enrichMarketSearchHit));
          } else {
            this.popular.set([]);
          }
          this.popularLoading.set(false);
        },
      });
  }

  /** Lifecycle: ngAfterViewInit. */
  ngAfterViewInit(): void {
    setTimeout(() => this.searchBarRef?.focusInput(), 0);
  }

  /** Lifecycle: ngOnDestroy. */
  ngOnDestroy(): void {
    this.fetchSub.unsubscribe();
  }

  protected onCancel(): void {
    this.dialogClose.emit();
  }

  protected onTabChange(tab: MarketPickerTab): void {
    this.activeTab.set(tab);
    this.browseFilter.set('');
    this.searchError.set(null);
    if (
      tab === MarketPickerTab.Quotes ||
      tab === MarketPickerTab.Spot ||
      tab === MarketPickerTab.Perpetuals
    ) {
      if (isSpotBrowseTab(tab)) {
        if (this.selectedQuote() === null) {
          const defaultQuote = defaultQuoteForTab(tab);
          if (defaultQuote) {
            this.selectedQuote.set(defaultQuote);
          }
        }
      }
      if (tab === MarketPickerTab.Perpetuals) {
        const perpetualQuote = defaultQuoteForTab(MarketPickerTab.Perpetuals);
        if (perpetualQuote) {
          this.selectedQuote.set(perpetualQuote);
        }
      }
      this.selectedExchangeIds.set(new Set());
    }
    if (tab === MarketPickerTab.Exchanges && this.browseExchangeId() === null) {
      const lastExchangeId = this.preferencesService.loadLastExchangeId();
      if (lastExchangeId !== null) {
        this.browseExchangeId.set(lastExchangeId);
        this.selectedExchangeIds.set(new Set([lastExchangeId]));
      }
    }
    this.activeNavIndex.set(0);
    this.queueFetch();
  }

  protected isTabActive(tab: MarketPickerTab): boolean {
    return this.activeTab() === tab;
  }

  protected onSearchChange(value: string): void {
    this.searchQuery.set(value);
    this.activeNavIndex.set(0);
    if (!isBrowseMarketTab(this.activeTab())) {
      this.queueFetch();
    }
  }

  protected onBrowseFilterChange(value: string): void {
    this.browseFilter.set(value);
    this.activeNavIndex.set(0);
    this.queueFetch();
  }

  protected onBrowseFilterClear(): void {
    this.browseFilter.set('');
    this.activeNavIndex.set(0);
    this.queueFetch();
  }

  protected onSearchClear(): void {
    this.searchQuery.set('');
    this.rawResults.set([]);
    this.searchLoading.set(false);
    this.activeNavIndex.set(0);
    this.queueFetch();
  }

  protected onQuickPick(item: EnrichedMarketSearchHit): void {
    if (this.isInWatchlist()(item.symbol, item.exchange_id)) {
      this.remove.emit({
        symbol: item.symbol,
        exchange_id: item.exchange_id,
        market_type: normalizeMarketType(item.market_type),
      });
      return;
    }
    this.onAdd(item);
  }

  protected onQuoteChange(quote: QuoteCurrency | null): void {
    this.selectedQuote.set(quote);
    this.activeNavIndex.set(0);
    this.queueFetch();
  }

  protected onToggleExchangeChip(exchangeId: number): void {
    this.selectedExchangeIds.update((current) => {
      const next = new Set(current);
      if (next.has(exchangeId)) {
        next.delete(exchangeId);
      } else {
        next.add(exchangeId);
      }
      return next;
    });
    this.activeNavIndex.set(0);
    this.queueFetch();
  }

  protected onClearExchangeTag(exchangeId: number): void {
    this.selectedExchangeIds.update((current) => {
      const next = new Set(current);
      next.delete(exchangeId);
      return next;
    });
    if (this.browseExchangeId() === exchangeId) {
      this.browseExchangeId.set(null);
    }
    this.activeNavIndex.set(0);
    this.queueFetch();
  }

  protected onBrowseExchangeSelect(exchangeId: number): void {
    this.browseExchangeId.set(exchangeId);
    this.selectedExchangeIds.set(new Set([exchangeId]));
    this.preferencesService.saveLastExchangeId(exchangeId);
    this.activeNavIndex.set(0);
    this.queueFetch();
  }

  protected onToggleGroup(key: string): void {
    this.expandedGroups.update((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  protected isGroupExpanded(key: string): boolean {
    return this.expandedGroups().has(key);
  }

  protected onFlatListToggle(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.flatList.set(checked);
    this.preferencesService.saveFlatList(checked);
    this.activeNavIndex.set(0);
  }

  protected onResultsKeydown(event: KeyboardEvent): void {
    const entries = this.navigableEntries();
    if (entries.length === 0) {
      return;
    }

    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.activeNavIndex.update((index) =>
          Math.min(index + 1, entries.length - 1),
        );
        this.scrollActiveIntoView();
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.activeNavIndex.update((index) => Math.max(index - 1, 0));
        this.scrollActiveIntoView();
        break;
      case 'Home':
        event.preventDefault();
        this.activeNavIndex.set(0);
        this.scrollActiveIntoView();
        break;
      case 'End':
        event.preventDefault();
        this.activeNavIndex.set(entries.length - 1);
        this.scrollActiveIntoView();
        break;
      case 'Enter':
        event.preventDefault();
        this.activateNavEntry(entries[this.activeNavIndex()]);
        break;
      default:
        break;
    }
  }

  protected rowNavKey(item: EnrichedMarketSearchHit): string {
    return navEntryKey({ kind: 'row', item });
  }

  protected isRowActive(item: EnrichedMarketSearchHit): boolean {
    return this.activeNavKey() === this.rowNavKey(item);
  }

  protected onAdd(item: EnrichedMarketSearchHit): void {
    this.recentsService.remember(item);
    this.assetImageCache.register(item.base, item.base_image_url);
    this.recents.set(this.recentsService.load().map(enrichMarketSearchHit));
    this.add.emit(item);
  }

  protected onRemove(item: EnrichedMarketSearchHit): void {
    this.remove.emit({
      symbol: item.symbol,
      exchange_id: item.exchange_id,
      market_type: normalizeMarketType(item.market_type),
    });
  }

  protected onRowClick(item: EnrichedMarketSearchHit): void {
    if (this.isInWatchlist()(item.symbol, item.exchange_id)) {
      this.onRemove(item);
    } else {
      this.onAdd(item);
    }
  }

  protected onRecentClick(item: EnrichedMarketSearchHit): void {
    if (this.isInWatchlist()(item.symbol, item.exchange_id)) {
      this.remove.emit({
        symbol: item.symbol,
        exchange_id: item.exchange_id,
        market_type: normalizeMarketType(item.market_type),
      });
      return;
    }
    this.onAdd(item);
  }

  private queueFetch(): void {
    const willFetch = this.buildFetchRequest() !== null;
    this.searchLoading.set(willFetch);
    if (willFetch) {
      this.searchError.set(null);
    }
    this.refresh$.next();
  }

  private buildFetchRequest() {
    const tab = this.activeTab();
    const q = this.searchQuery().trim();
    const quote = this.selectedQuote();

    if (tab === MarketPickerTab.Search) {
      if (q.length < MIN_SYMBOL_SEARCH_LENGTH) {
        return null;
      }
      const exchangeId = singleExchangeIdForApi(this.selectedExchangeIds());
      const marketType =
        exchangeId != null
          ? primaryMarketTypeForExchange(this.exchanges(), exchangeId)
          : MarketType.Spot;
      return this.marketSearchService.search({
        q,
        marketType,
        exchangeId,
        quote: quote ?? undefined,
      });
    }

    if (tab === MarketPickerTab.Exchanges) {
      const browseId = this.browseExchangeId();
      if (browseId === null) {
        return null;
      }
      return this.marketSearchService.browse({
        marketType: primaryMarketTypeForExchange(this.exchanges(), browseId),
        exchangeId: browseId,
        quote: quote ?? undefined,
        q: q || null,
      });
    }

    if (tab === MarketPickerTab.Perpetuals) {
      return this.browseRequest({
        marketType: MarketType.Perpetual,
        quote,
      });
    }

    if (tab === MarketPickerTab.Spot) {
      return this.browseRequest({
        marketType: MarketType.Spot,
        quote,
      });
    }

    if (!quote) {
      return null;
    }
    return this.browseRequest({
      marketType: MarketType.Spot,
      quote,
    });
  }

  private browseRequest(options: {
    marketType: MarketType;
    quote: QuoteCurrency | null;
  }) {
    const filterQ = this.browseFilter().trim();
    const exchangeId = singleExchangeIdForApi(this.selectedExchangeIds());
    const limit =
      filterQ || exchangeId !== null
        ? MARKET_PICKER_BROWSE_FILTERED_LIMIT
        : MARKET_PICKER_BROWSE_LIMIT;
    return this.marketSearchService.browse({
      marketType: options.marketType,
      quote: options.quote ?? defaultQuoteForMarketType(options.marketType),
      exchangeId,
      q: filterQ || null,
      limit,
    });
  }

  private formatSearchError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const body = error.error;
      if (typeof body === 'string' && body.trim()) {
        return body;
      }
      if (
        body &&
        typeof body === 'object' &&
        'message' in body &&
        typeof body.message === 'string' &&
        body.message.trim()
      ) {
        return body.message;
      }
      if (error.status > 0) {
        return `Market lookup failed (${error.status}). Try again or adjust your filters.`;
      }
      return 'Market lookup failed. Check your connection and try again.';
    }
    return 'Market lookup failed. Try again or adjust your filters.';
  }

  private needsClientExchangeFilter(): boolean {
    return this.selectedExchangeIds().size > 1;
  }

  private autoExpandGroups(hits: EnrichedMarketSearchHit[]): void {
    if (this.useFlatDisplay()) {
      this.expandedGroups.set(new Set());
      return;
    }
    const groups = groupMarketSearchHits(
      filterMarketSearchHits(hits, {
        quote: null,
        exchangeIds: this.needsClientExchangeFilter()
          ? this.selectedExchangeIds()
          : new Set(),
      }),
    );
    const expandable = groups.filter((group) => group.items.length > 1);
    if (expandable.length === 1) {
      this.expandedGroups.set(new Set([expandable[0].key]));
      return;
    }
    this.expandedGroups.set(new Set(expandable.map((group) => group.key)));
  }

  private activateNavEntry(entry: MarketPickerNavEntry | undefined): void {
    if (!entry) {
      return;
    }
    if (entry.kind === 'group') {
      this.onToggleGroup(entry.key);
      return;
    }
    this.onRowClick(entry.item);
  }

  private scrollActiveIntoView(): void {
    const key = this.activeNavKey();
    if (!key) {
      return;
    }
    requestAnimationFrame(() => {
      const root = this.resultsListRef?.nativeElement;
      const target = root?.querySelector<HTMLElement>(
        `[data-nav-key="${key}"]`,
      );
      target?.scrollIntoView({ block: 'nearest' });
    });
  }

  private cacheAssetImages(hits: readonly MarketSearchHit[]): void {
    this.assetImageCache.registerHits(hits);
  }
}
