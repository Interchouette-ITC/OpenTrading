// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import {
  OrderBookStreamService,
  orderBookMatchesSubscription,
  type OrderBookStreamSubscription,
} from '../../core/market/order-book-stream.service';
import { PriceSegmentsComponent } from '../price-segments/price-segments.component';
import type {
  OrderBookLevel,
  OrderBookSnapshot,
} from '../../core/types/order-book.types';
import {
  bidAskImbalance,
  changedLevelKeys,
  groupLevels,
  largestWallOnSide,
  levelKey,
  maxQuantityPerSide,
  midPrice,
  resolveTickSize,
  type OrderBookTickGroup,
} from '../../core/market/order-book.util';
import { formatPrice, formatVolume } from '../../core/shell/number-format.util';
import type { MarketType } from '../../core/market/market-type.util';
import type {
  PriceDirection,
  PriceSegment,
} from '../../core/chart/indicators/price-segments.util';
import { getPriceSegments } from '../../core/chart/indicators/price-segments.util';
import {
  ORDER_BOOK_EXPANDED_DEPTH,
  ORDER_BOOK_FLASH_MS,
  ORDER_BOOK_TICK_GROUP_OPTIONS,
} from '../../core/constants/order-book.constants';
import { DEFAULT_ORDER_BOOK_TICK_GROUP } from '../../core/constants/first-load.defaults';
import {
  ORDER_BOOK_CUMULATIVE_STORAGE_KEY,
  ORDER_BOOK_TICK_GROUP_STORAGE_KEY,
} from '../../core/constants/storage-keys';
import { CssVarsDirective } from '../../core/directives/css-vars.directive';
import { armSectionHeaderGesture } from '../../core/shell/section-header-gesture.util';

const EXPANDED_DEPTH = ORDER_BOOK_EXPANDED_DEPTH;
const FLASH_MS = ORDER_BOOK_FLASH_MS;

interface DisplayLevel extends OrderBookLevel {
  barPercent: number;
  cumulativeQty: number | null;
  flash: boolean;
  trackKey: string;
}

const TICK_GROUP_OPTIONS = ORDER_BOOK_TICK_GROUP_OPTIONS;

/**
 * Collapsible order book with live depth when expanded.
 */
@Component({
  selector: 'app-order-book-panel',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    PriceSegmentsComponent,
    CssVarsDirective,
  ],
  templateUrl: './order-book-panel.component.html',
  styleUrl: './order-book-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OrderBookPanelComponent {
  private readonly orderBookStream = inject(OrderBookStreamService);
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private lastStatsInstrumentKey = '';

  readonly symbol = input.required<string>();
  readonly exchangeId = input.required<number>();
  readonly marketType = input.required<MarketType>();
  readonly expanded = input.required<boolean>();
  readonly orderBookSupported = input(true);
  readonly fallbackBid = input<number | null | undefined>(null);
  readonly fallbackAsk = input<number | null | undefined>(null);

  readonly expandedChange = output<boolean>();
  /** Emits when the section header starts a drag (mousedown of the gesture). */
  readonly sectionDragStart = output<MouseEvent>();

  protected readonly loading = signal(false);
  protected readonly waiting = signal(false);
  /** Levels per side that fit the painted slot (keeps Mid visible). */
  private readonly fitDepth = signal(EXPANDED_DEPTH);
  protected readonly snapshot = signal<OrderBookSnapshot | null>(null);
  /** Last live book kept for collapsed header stats (imbalance, wall). */
  protected readonly headerBook = signal<OrderBookSnapshot | null>(null);
  protected readonly streamConnected = this.orderBookStream.connected;
  protected readonly streamError = this.orderBookStream.streamError;
  protected readonly cumulativeMode = signal(this.readCumulativeMode());
  protected readonly tickGroup = signal<OrderBookTickGroup>(
    this.readTickGroup(),
  );
  protected readonly flashedKeys = signal<Set<string>>(new Set());

  protected readonly tickGroupOptions = TICK_GROUP_OPTIONS;

  protected readonly formatPrice = formatPrice;
  protected readonly formatVolume = formatVolume;
  protected readonly getPriceSegments = getPriceSegments;

  private readonly lastSeenBidWallPrice = signal<number | undefined>(undefined);
  private readonly previousBidWallPrice = signal<number | undefined>(undefined);
  private readonly lastSeenAskWallPrice = signal<number | undefined>(undefined);
  private readonly previousAskWallPrice = signal<number | undefined>(undefined);

  protected readonly bestBid = computed(() => {
    const book = this.snapshot();
    if (book?.best_bid != null && Number.isFinite(book.best_bid)) {
      return book.best_bid;
    }
    const bid = this.fallbackBid();
    return bid != null && Number.isFinite(bid) ? bid : null;
  });

  protected readonly bestAsk = computed(() => {
    const book = this.snapshot();
    if (book?.best_ask != null && Number.isFinite(book.best_ask)) {
      return book.best_ask;
    }
    const ask = this.fallbackAsk();
    return ask != null && Number.isFinite(ask) ? ask : null;
  });

  protected readonly mid = computed(() =>
    midPrice(this.bestBid(), this.bestAsk()),
  );

  protected readonly hasBookContent = computed(() => {
    const book = this.snapshot();
    return book != null && (book.bids.length > 0 || book.asks.length > 0);
  });

  protected readonly showUnsupportedNotice = computed(
    () => this.expanded() && !this.orderBookSupported(),
  );

  protected readonly showStreamError = computed(() => {
    if (!this.expanded() || !this.orderBookSupported()) return false;
    if (this.hasBookContent()) return false;
    return this.streamError() != null;
  });

  protected readonly imbalance = computed(() => {
    const book = this.statsBook();
    if (!book) return null;
    return bidAskImbalance(book.bids, book.asks);
  });

  protected readonly bidWall = computed(() => {
    const book = this.statsBook();
    if (!book) return null;
    return largestWallOnSide('bid', book.bids);
  });

  protected readonly askWall = computed(() => {
    const book = this.statsBook();
    if (!book) return null;
    return largestWallOnSide('ask', book.asks);
  });

  private wallDirection(
    current: number | null,
    previous: number | undefined,
  ): PriceDirection {
    if (current == null || !Number.isFinite(current)) return 'neutral';
    if (previous != null && Number.isFinite(previous) && current !== previous) {
      return current > previous ? 'up' : 'down';
    }
    return 'neutral';
  }

  protected readonly bidWallPriceSegments = computed((): PriceSegment[] => {
    const w = this.bidWall();
    if (!w) return [{ text: '—', changed: false }];
    return getPriceSegments(
      w.price,
      this.previousBidWallPrice(),
      this.wallDirection(w.price, this.previousBidWallPrice()),
    );
  });

  protected readonly askWallPriceSegments = computed((): PriceSegment[] => {
    const w = this.askWall();
    if (!w) return [{ text: '—', changed: false }];
    return getPriceSegments(
      w.price,
      this.previousAskWallPrice(),
      this.wallDirection(w.price, this.previousAskWallPrice()),
    );
  });

  /** Book used for header metrics: live when expanded, cached when collapsed. */
  private readonly statsBook = computed(() => {
    if (this.expanded()) {
      return this.snapshot() ?? this.headerBook();
    }
    return this.headerBook();
  });

  protected readonly showCumulativeColumn = computed(() =>
    this.cumulativeMode(),
  );

  protected readonly askLevels = computed(() =>
    this.levelsForDisplay(this.snapshot()?.asks ?? [], 'ask'),
  );

  protected readonly bidLevels = computed(() =>
    this.levelsForDisplay(this.snapshot()?.bids ?? [], 'bid'),
  );

  /** Drives waiting/loading from stream connection while expanded. */
  constructor() {
    effect(() => {
      if (!this.expanded()) return;
      if (this.streamConnected() && !this.snapshot()) {
        this.loading.set(false);
        this.waiting.set(true);
      }
    });

    effect((onCleanup) => {
      if (!this.expanded()) {
        this.fitDepth.set(EXPANDED_DEPTH);
        return;
      }
      // Re-measure when depth content arrives (host size may not change).
      void this.snapshot();
      void this.hasBookContent();
      const host = this.hostRef.nativeElement;
      const update = (): void => this.updateFitDepth(host);
      update();
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const ro = new ResizeObserver(() => update());
      ro.observe(host);
      onCleanup(() => ro.disconnect());
    });

    effect((onCleanup) => {
      const sym = this.symbol();
      const exId = this.exchangeId();
      const marketType = this.marketType();
      const isExpanded = this.expanded();
      const orderBookSupported = this.orderBookSupported();

      if (!sym || exId == null) {
        this.snapshot.set(null);
        this.headerBook.set(null);
        this.lastStatsInstrumentKey = '';
        this.loading.set(false);
        this.waiting.set(false);
        this.orderBookStream.disconnect();
        return;
      }

      const instrumentKey = `${exId}:${marketType}:${sym}`;
      if (instrumentKey !== this.lastStatsInstrumentKey) {
        this.snapshot.set(null);
        this.headerBook.set(null);
        this.lastStatsInstrumentKey = instrumentKey;
        this.lastSeenBidWallPrice.set(undefined);
        this.previousBidWallPrice.set(undefined);
        this.lastSeenAskWallPrice.set(undefined);
        this.previousAskWallPrice.set(undefined);
        this.flashedKeys.set(new Set());
      }

      if (!isExpanded || !orderBookSupported) {
        this.orderBookStream.disconnect();
        this.loading.set(false);
        this.waiting.set(false);
        return;
      }

      let cancelled = false;
      let streamSub: Subscription | null = null;
      let flashTimer: ReturnType<typeof setTimeout> | null = null;

      const streamSubscription: OrderBookStreamSubscription = {
        symbol: sym,
        exchange_id: exId,
        market_type: marketType,
        depth: EXPANDED_DEPTH,
      };

      const applySnapshot = (data: OrderBookSnapshot) => {
        if (cancelled) return;
        if (!orderBookMatchesSubscription(data, streamSubscription)) return;
        this.loading.set(false);
        this.waiting.set(false);
        if (data.bids.length === 0 && data.asks.length === 0) {
          this.waiting.set(true);
          return;
        }
        const previous = this.snapshot();
        const changed = changedLevelKeys(previous, data);
        if (changed.size > 0) {
          this.flashedKeys.set(changed);
          if (flashTimer != null) clearTimeout(flashTimer);
          flashTimer = setTimeout(() => {
            if (!cancelled) this.flashedKeys.set(new Set());
          }, FLASH_MS);
        }
        this.snapshot.set(data);
        this.headerBook.set(data);

        const bidWallPrice = this.bidWall()?.price;
        if (bidWallPrice != null && Number.isFinite(bidWallPrice)) {
          const prevSeen = this.lastSeenBidWallPrice();
          if (
            prevSeen != null &&
            Number.isFinite(prevSeen) &&
            prevSeen !== bidWallPrice
          ) {
            this.previousBidWallPrice.set(prevSeen);
          }
          this.lastSeenBidWallPrice.set(bidWallPrice);
        }
        const askWallPrice = this.askWall()?.price;
        if (askWallPrice != null && Number.isFinite(askWallPrice)) {
          const prevSeen = this.lastSeenAskWallPrice();
          if (
            prevSeen != null &&
            Number.isFinite(prevSeen) &&
            prevSeen !== askWallPrice
          ) {
            this.previousAskWallPrice.set(prevSeen);
          }
          this.lastSeenAskWallPrice.set(askWallPrice);
        }
      };

      this.snapshot.set(null);
      this.loading.set(true);
      this.waiting.set(false);

      this.orderBookStream.subscribe(streamSubscription);

      streamSub = this.orderBookStream.snapshot$.subscribe({
        next: (data) => applySnapshot(data),
      });

      onCleanup(() => {
        cancelled = true;
        if (flashTimer != null) clearTimeout(flashTimer);
        streamSub?.unsubscribe();
        this.orderBookStream.disconnect();
      });
    });
  }

  protected toggleExpanded(): void {
    this.expandedChange.emit(!this.expanded());
  }

  /**
   * Header chrome: click toggles expand; drag past threshold starts section
   * move (does not toggle).
   */
  protected onHeadMouseDown(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    armSectionHeaderGesture({
      startEvent: event,
      onDragStart: (start) => this.sectionDragStart.emit(start),
      onClick: () => this.toggleExpanded(),
    });
  }

  protected toggleCumulative(event: MouseEvent): void {
    event.stopPropagation();
    const next = !this.cumulativeMode();
    this.cumulativeMode.set(next);
    this.persistCumulativeMode(next);
  }

  protected onTickGroupChange(value: OrderBookTickGroup): void {
    if (!TICK_GROUP_OPTIONS.some((option) => option.value === value)) return;
    this.tickGroup.set(value);
    this.persistTickGroup(value);
  }

  protected roundImbalancePct(pct: number): number {
    return Math.round(pct);
  }

  private levelsForDisplay(
    levels: OrderBookLevel[],
    side: 'bid' | 'ask',
  ): DisplayLevel[] {
    const tickSize = resolveTickSize(this.tickGroup(), this.mid());
    const depth = Math.max(1, Math.min(EXPANDED_DEPTH, this.fitDepth()));
    const grouped = groupLevels(levels.slice(0, depth), tickSize, side);
    const cumulative = this.cumulativeMode();
    let running = 0;
    const withMeta = grouped.map((level, index) => {
      if (cumulative) {
        running += level.quantity;
      }
      return {
        ...level,
        cumulativeQty: cumulative ? running : null,
        trackKey: `${side}:${index}:${level.price}`,
      };
    });
    const ordered = side === 'ask' ? [...withMeta].reverse() : withMeta;
    const barBasis = cumulative ? running : maxQuantityPerSide(grouped);
    const flashed = this.flashedKeys();
    return ordered.map((level) => {
      const barQty =
        cumulative && level.cumulativeQty != null
          ? level.cumulativeQty
          : level.quantity;
      return {
        ...level,
        barPercent: barBasis > 0 ? Math.min(100, (barQty / barBasis) * 100) : 0,
        flash: flashed.has(levelKey(side, level.price)),
        trackKey: level.trackKey,
      };
    });
  }

  /** Keeps full depth in the tree so clipped rows still exist when folded. */
  private updateFitDepth(host: HTMLElement): void {
    const hostH = host.clientHeight;
    if (hostH < 8) {
      return;
    }
    // Keep full depth in the tree so clipped rows still exist when folded.
    if (this.fitDepth() !== EXPANDED_DEPTH) {
      this.fitDepth.set(EXPANDED_DEPTH);
    }
    // Do not pin scrollTop — short slots use hidden-scrollbar wheel; stream /
    // ResizeObserver must not jump the body back to the top.
  }

  private readCumulativeMode(): boolean {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(ORDER_BOOK_CUMULATIVE_STORAGE_KEY) === '1';
  }

  private persistCumulativeMode(enabled: boolean): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(
      ORDER_BOOK_CUMULATIVE_STORAGE_KEY,
      enabled ? '1' : '0',
    );
  }

  private readTickGroup(): OrderBookTickGroup {
    if (typeof localStorage === 'undefined')
      return DEFAULT_ORDER_BOOK_TICK_GROUP;
    const raw = localStorage.getItem(ORDER_BOOK_TICK_GROUP_STORAGE_KEY);
    if (!raw) return DEFAULT_ORDER_BOOK_TICK_GROUP;
    if (raw === 'auto') return 'auto';
    return TICK_GROUP_OPTIONS.some((option) => option.value === raw)
      ? (raw as OrderBookTickGroup)
      : DEFAULT_ORDER_BOOK_TICK_GROUP;
  }

  private persistTickGroup(group: OrderBookTickGroup): void {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ORDER_BOOK_TICK_GROUP_STORAGE_KEY, group);
  }
}
