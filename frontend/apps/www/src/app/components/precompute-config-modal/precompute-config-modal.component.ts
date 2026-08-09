// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { ModalComponent } from '../modal/modal.component';
import {
  PrecomputeConfig,
  PrecomputeIntervalConfig,
  PrecomputeCurrentValueKind,
  defaultPrecomputeConfig,
  normalizePrecomputeConfig,
  chartTimeframeToInterval,
} from '../../core/types/precompute-config.types';
import { CHART_INTERVAL_OPTIONS } from '../chart-interval-toolbar/chart-interval-toolbar.component';
import { ChartSelectionService } from '../../core/chart/load/chart-selection.service';
import { ChartIntervalCapabilitiesService } from '../../core/chart/load/chart-interval-capabilities.service';
import { DEFAULT_DETAIL_SELECTION } from '../../core/constants/first-load.defaults';

type BlockHelpKey = 'trends' | 'performance' | 'feed' | 'orderbook';

interface BlockHelpRow {
  key: BlockHelpKey;
  title: string;
  body: string;
}

const BLOCK_HELP_ROWS: BlockHelpRow[] = [
  {
    key: 'trends',
    title: 'Include yearly/period trends',
    body: 'Adds five compact trend windows to the JSON trends object: last 24 days (1D bars), last week (4H), last day (1H), last 6 hours (15M), and yearly (1D). Each window is a summary only (start/end price, % change, high, low, volume sum)—no full OHLC arrays. Useful for multi-timeframe bias without heavy candle data.',
  },
  {
    key: 'performance',
    title: 'Include daily performance panel',
    body: 'Adds six period return percentages from daily closes under performance: 1D, 1W, 1M, 3M, 6M, and 1Y. Lightweight momentum and drawdown context; does not add intraday candles.',
  },
  {
    key: 'feed',
    title: 'Include feed snapshot (bid, ask, spread, stats)',
    body: 'Adds realtime bid, ask, spread, and trade stats from the WebSocket feed when connected.',
  },
  {
    key: 'orderbook',
    title: 'Include order book snapshot',
    body: 'Adds top bid/ask levels (10 per side), best bid/ask, spread %, bid/ask imbalance, and largest wall from live feed or REST. Only for exchanges that support order book depth (e.g. Binance, Coinbase).',
  },
];

const PANEL_INTRO =
  'Choose what market data is sent with your AI messages for the current symbol. A REST price snapshot (last price, 24h high/low, volume) is always included. Check options below to add candle series, indicators, trend summaries, performance returns, live bid/ask, or order book depth—unchecked items are omitted to keep requests smaller.';

const CURRENT_VALUE_KEYS: Record<
  PrecomputeCurrentValueKind,
  keyof Pick<
    PrecomputeIntervalConfig,
    | 'candlesCurrentValue'
    | 'macdCurrentValue'
    | 'rsiCurrentValue'
    | 'mfiCurrentValue'
    | 'volumeCurrentValue'
  >
> = {
  candles: 'candlesCurrentValue',
  macd: 'macdCurrentValue',
  rsi: 'rsiCurrentValue',
  mfi: 'mfiCurrentValue',
  volume: 'volumeCurrentValue',
};

/** PrecomputeConfigModalComponent — public API. */
@Component({
  selector: 'app-precompute-config-modal',
  standalone: true,
  imports: [ModalComponent],
  templateUrl: './precompute-config-modal.component.html',
  styleUrl: './precompute-config-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class PrecomputeConfigModalComponent {
  private readonly chartSelection = inject(ChartSelectionService);
  private readonly capabilities = inject(ChartIntervalCapabilitiesService);

  readonly isOpen = input.required<boolean>();
  readonly currentTimeframe = input.required<string>();
  readonly config = input.required<PrecomputeConfig>();

  readonly closed = output<void>();
  readonly configChange = output<PrecomputeConfig>();

  readonly localConfig = signal<PrecomputeConfig>(defaultPrecomputeConfig());

  readonly currentIntervalLabel = signal<string>('');

  readonly modalTitle = computed(() => {
    const label = this.currentIntervalLabel();
    return label
      ? `Precomputed data configuration (${label})`
      : 'Precomputed data configuration';
  });

  readonly intervalsList = computed(() => {
    const exchangeId =
      this.chartSelection.selection()?.exchangeId ??
      DEFAULT_DETAIL_SELECTION.exchangeId;
    return this.capabilities.precomputeIntervalsFor(exchangeId);
  });

  readonly blockRows = BLOCK_HELP_ROWS;

  readonly panelIntro = PANEL_INTRO;

  /** Checked block keys; each may show its own help text (not mutually exclusive). */
  readonly visibleBlockHelpKeys = computed(() => {
    const blocks = this.localConfig().blocks;
    const keys: BlockHelpKey[] = [];
    if (blocks.includeTrends) keys.push('trends');
    if (blocks.includePerformancePanel) keys.push('performance');
    if (blocks.includeFeedSnapshot) keys.push('feed');
    if (blocks.includeOrderBook) keys.push('orderbook');
    return keys;
  });

  private modalWasOpen = false;
  private syncedTimeframe = '';

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      const open = this.isOpen();
      const cfg = this.config();
      const tf = this.currentTimeframe();
      if (open && cfg && (!this.modalWasOpen || tf !== this.syncedTimeframe)) {
        this.localConfig.set(this.deepClone(cfg));
        this.syncedTimeframe = tf;
      }
      this.modalWasOpen = open;
      if (!open) {
        this.syncedTimeframe = '';
      }
      if (tf) {
        const interval = chartTimeframeToInterval(tf);
        const opt = CHART_INTERVAL_OPTIONS.find((o) => o.value === tf);
        this.currentIntervalLabel.set(opt?.label ?? interval ?? tf);
      }
    });
  }

  private deepClone(c: PrecomputeConfig): PrecomputeConfig {
    return normalizePrecomputeConfig(c);
  }

  /** Whether is candle selected. */
  isCandleSelected(interval: string): boolean {
    return this.localConfig().intervals.candles.includes(interval);
  }

  /** Toggles candle. */
  toggleCandle(interval: string): void {
    const cur = this.localConfig();
    const candles = cur.intervals.candles.includes(interval)
      ? cur.intervals.candles.filter((i) => i !== interval)
      : [...cur.intervals.candles, interval].sort();
    const next: PrecomputeConfig = {
      ...cur,
      intervals: { ...cur.intervals, candles },
    };
    this.localConfig.set(next);
    this.configChange.emit(next);
  }

  /** Whether is indicator selected. */
  isIndicatorSelected(
    kind: keyof Omit<
      PrecomputeIntervalConfig,
      | 'candlesCurrentValue'
      | 'macdCurrentValue'
      | 'rsiCurrentValue'
      | 'mfiCurrentValue'
      | 'volumeCurrentValue'
    >,
    interval: string,
  ): boolean {
    return this.localConfig().intervals[kind].includes(interval);
  }

  /** Toggles indicator. */
  toggleIndicator(
    kind: keyof Omit<
      PrecomputeIntervalConfig,
      | 'candlesCurrentValue'
      | 'macdCurrentValue'
      | 'rsiCurrentValue'
      | 'mfiCurrentValue'
      | 'volumeCurrentValue'
    >,
    interval: string,
  ): void {
    const cur = this.localConfig();
    const arr = cur.intervals[kind];
    const next = arr.includes(interval)
      ? arr.filter((i) => i !== interval)
      : [...arr, interval].sort();
    const updated: PrecomputeConfig = {
      ...cur,
      intervals: { ...cur.intervals, [kind]: next },
    };
    this.localConfig.set(updated);
    this.configChange.emit(updated);
  }

  /** Whether is current value enabled. */
  isCurrentValueEnabled(kind: PrecomputeCurrentValueKind): boolean {
    const key = CURRENT_VALUE_KEYS[kind];
    return this.localConfig().intervals[key];
  }

  /** Toggles current value. */
  toggleCurrentValue(kind: PrecomputeCurrentValueKind, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    const key = CURRENT_VALUE_KEYS[kind];
    const cur = this.localConfig();
    const next: PrecomputeConfig = {
      ...cur,
      intervals: { ...cur.intervals, [key]: checked },
    };
    this.localConfig.set(next);
    this.configChange.emit(next);
  }

  /** Include trends. */
  get includeTrends(): boolean {
    return this.localConfig().blocks.includeTrends;
  }

  /** Include trends. */
  set includeTrends(v: boolean) {
    const cur = this.localConfig();
    const next: PrecomputeConfig = {
      ...cur,
      blocks: { ...cur.blocks, includeTrends: v },
    };
    this.localConfig.set(next);
    this.configChange.emit(next);
  }

  /** Include performance panel. */
  get includePerformancePanel(): boolean {
    return this.localConfig().blocks.includePerformancePanel;
  }

  /** Include performance panel. */
  set includePerformancePanel(v: boolean) {
    const cur = this.localConfig();
    const next: PrecomputeConfig = {
      ...cur,
      blocks: { ...cur.blocks, includePerformancePanel: v },
    };
    this.localConfig.set(next);
    this.configChange.emit(next);
  }

  /** Include feed snapshot. */
  get includeFeedSnapshot(): boolean {
    return this.localConfig().blocks.includeFeedSnapshot;
  }

  /** Include feed snapshot. */
  set includeFeedSnapshot(v: boolean) {
    const cur = this.localConfig();
    const next: PrecomputeConfig = {
      ...cur,
      blocks: { ...cur.blocks, includeFeedSnapshot: v },
    };
    this.localConfig.set(next);
    this.configChange.emit(next);
  }

  /** Include order book. */
  get includeOrderBook(): boolean {
    return this.localConfig().blocks.includeOrderBook;
  }

  /** Include order book. */
  set includeOrderBook(v: boolean) {
    const cur = this.localConfig();
    const next: PrecomputeConfig = {
      ...cur,
      blocks: { ...cur.blocks, includeOrderBook: v },
    };
    this.localConfig.set(next);
    this.configChange.emit(next);
  }

  /** Whether is block checked. */
  isBlockChecked(key: BlockHelpKey): boolean {
    const blocks = this.localConfig().blocks;
    switch (key) {
      case 'trends':
        return blocks.includeTrends;
      case 'performance':
        return blocks.includePerformancePanel;
      case 'feed':
        return blocks.includeFeedSnapshot;
      case 'orderbook':
        return blocks.includeOrderBook;
    }
  }

  /** Show block help. */
  showBlockHelp(key: BlockHelpKey): boolean {
    return this.visibleBlockHelpKeys().includes(key);
  }

  private setBlockChecked(key: BlockHelpKey, checked: boolean): void {
    switch (key) {
      case 'trends':
        this.includeTrends = checked;
        break;
      case 'performance':
        this.includePerformancePanel = checked;
        break;
      case 'feed':
        this.includeFeedSnapshot = checked;
        break;
      case 'orderbook':
        this.includeOrderBook = checked;
        break;
    }
  }

  /** Handles block checkbox change. */
  onBlockCheckboxChange(key: BlockHelpKey, event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.setBlockChecked(key, checked);
  }

  /** Block input id. */
  blockInputId(key: BlockHelpKey): string {
    return `precompute-block-${key}`;
  }

  /** Whether is current timeframe. */
  isCurrentTimeframe(interval: string): boolean {
    const tf = this.currentTimeframe();
    const mapped = chartTimeframeToInterval(tf);
    return mapped === interval;
  }

  /** Handles reset. */
  onReset(): void {
    const base = defaultPrecomputeConfig();
    this.localConfig.set(base);
    this.configChange.emit(base);
  }

  /** Check all. */
  checkAll(): void {
    const all = [...this.intervalsList()];
    const next: PrecomputeConfig = {
      intervals: {
        candles: [...all],
        macd: [...all],
        rsi: [...all],
        mfi: [...all],
        volume: [...all],
        candlesCurrentValue: false,
        macdCurrentValue: false,
        rsiCurrentValue: false,
        mfiCurrentValue: false,
        volumeCurrentValue: false,
      },
      blocks: {
        includeTrends: true,
        includePerformancePanel: true,
        includeFeedSnapshot: true,
        includeOrderBook: true,
      },
    };
    this.localConfig.set(next);
    this.configChange.emit(next);
  }

  /** Uncheck all. */
  uncheckAll(): void {
    const next: PrecomputeConfig = {
      intervals: {
        candles: [],
        macd: [],
        rsi: [],
        mfi: [],
        volume: [],
        candlesCurrentValue: false,
        macdCurrentValue: false,
        rsiCurrentValue: false,
        mfiCurrentValue: false,
        volumeCurrentValue: false,
      },
      blocks: {
        includeTrends: false,
        includePerformancePanel: false,
        includeFeedSnapshot: false,
        includeOrderBook: false,
      },
    };
    this.localConfig.set(next);
    this.configChange.emit(next);
  }

  /** Handles cancel. */
  onCancel(): void {
    this.closed.emit();
  }
}
