// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  effect,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AlertStoreService } from '../../../core/alerts/alert-store.service';
import {
  WatchlistService,
  type WatchlistItem,
} from '../../../core/market/watchlist.service';
import { TIMEFRAME_OPTIONS } from '../../../core/types/timeframe.types';
import {
  DEFAULT_ALERT_CANDLE_SOURCE,
  DEFAULT_ALERT_SOUND_DOWN_ID,
  DEFAULT_ALERT_SOUND_FLAT_ID,
  DEFAULT_ALERT_SOUND_REVERSAL_ID,
  DEFAULT_ALERT_SOUND_UP_ID,
  DEFAULT_ALERT_VOLUME,
} from '../../../core/constants/alert.constants';
import { snapAlertVolume } from '../../../core/alerts/alert-volume.util';
import type {
  CandleSoundAlert,
  IndicatorFilter,
  ReversalPatternId,
} from '../../../core/types/alert.types';
import { buildCandleSoundAlertDraft } from '../../../core/alerts/alert-factory.util';
import {
  DEFAULT_MARKET_TYPE,
  normalizeMarketType,
} from '../../../core/market/market-type.util';
import {
  PRICE_CANDLE_MODES,
  PRICE_CANDLE_MODE_LABELS,
  PriceCandleMode,
} from '../../../core/types/center-chart.types';
import { parseAlertCandleSource } from '../../../core/alerts/alert-candle-source.util';
import { resolveAlertSoundId } from '../../../core/alerts/alert-sound-catalog.util';
import { AlertSoundPickerComponent } from '../alert-sound-picker/alert-sound-picker.component';
import { IndicatorFilterEditorComponent } from '../indicator-filter-editor/indicator-filter-editor.component';
import { ReversalSoundsEditorComponent } from '../reversal-sounds-editor/reversal-sounds-editor.component';
import { ChartService } from '../../../core/chart/load/chart.service';
import { IndicatorSnapshotService } from '../../../core/chart/indicators/indicator-snapshot.service';
import {
  ALERT_GROUP_NAME_PRESETS,
  ALERT_OHLC_LIMIT,
} from '../../../core/constants/alert.constants';
import type { IndicatorFilterEvaluation } from '../../../core/alerts/alert-condition.util';
import {
  detectReversalOnBar,
  REVERSAL_KIND_NONE,
  type ReversalKindCode,
} from '../../../core/pattern/reversal.util';
import { firstValueFrom } from 'rxjs';

export interface CandleSoundFormDraft {
  symbol: string;
  exchangeId: number;
  exchange: string;
  marketType: string;
  interval: string;
  candleSource?: PriceCandleMode;
  name: string;
  soundUpId: string;
  soundDownId: string;
  soundFlatId: string;
  playOnUp: boolean;
  playOnDown: boolean;
  playOnFlat: boolean;
  volumeUp: number;
  volumeDown: number;
  volumeFlat: number;
  volumeReversal?: number;
  enabled: boolean;
}

/** CandleSoundAlertFormComponent — public API. */
@Component({
  selector: 'app-candle-sound-alert-form',
  imports: [
    CommonModule,
    AlertSoundPickerComponent,
    IndicatorFilterEditorComponent,
    ReversalSoundsEditorComponent,
  ],
  templateUrl: './candle-sound-alert-form.component.html',
  styleUrl: './candle-sound-alert-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CandleSoundAlertFormComponent {
  private readonly alertStore = inject(AlertStoreService);
  private readonly watchlistService = inject(WatchlistService);
  private readonly chartService = inject(ChartService);
  private readonly indicatorSnapshot = inject(IndicatorSnapshotService);

  /** When set, form edits an existing alert; otherwise creates a new one. */
  readonly editingAlert = input<CandleSoundAlert | null>(null);

  readonly initialDraft = input<Partial<CandleSoundFormDraft> | null>(null);

  readonly saved = output<CandleSoundAlert>();
  readonly cancelled = output<void>();

  protected readonly timeframeOptions = TIMEFRAME_OPTIONS;
  protected readonly candleSourceOptions = PRICE_CANDLE_MODES;
  protected readonly candleSourceLabels = PRICE_CANDLE_MODE_LABELS;
  protected readonly groups = this.alertStore.groups;
  protected readonly groupPresets = ALERT_GROUP_NAME_PRESETS;

  /** Watchlist symbols for the select, grouped by list; duplicates dropped after first list. */
  protected readonly symbolSelectGroups = computed(() => {
    const lists = [...this.watchlistService.watchlistLists()];
    const activeId = this.watchlistService.currentActiveListId();
    lists.sort((a, b) => {
      if (a.id === activeId) return -1;
      if (b.id === activeId) return 1;
      return a.id - b.id;
    });
    const seen = new Set<string>();
    const groups: { listId: number; name: string; items: WatchlistItem[] }[] =
      [];
    for (const list of lists) {
      const items: WatchlistItem[] = [];
      for (const item of this.watchlistService.listItemsFor(list.id)) {
        const key = `${item.symbol}|${item.exchange_id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        items.push(item);
      }
      if (items.length > 0) {
        groups.push({ listId: list.id, name: list.name, items });
      }
    }
    return groups;
  });

  protected readonly allWatchlistItems = computed(() =>
    this.symbolSelectGroups().flatMap((group) => group.items),
  );

  protected readonly symbol = signal('');
  protected readonly exchangeId = signal(0);
  protected readonly exchange = signal('');
  protected readonly marketType = signal(DEFAULT_MARKET_TYPE);
  protected readonly interval = signal('3m');
  protected readonly candleSource = signal<PriceCandleMode>(
    DEFAULT_ALERT_CANDLE_SOURCE,
  );
  protected readonly name = signal('');
  protected readonly soundUpId = signal(DEFAULT_ALERT_SOUND_UP_ID);
  protected readonly soundDownId = signal(DEFAULT_ALERT_SOUND_DOWN_ID);
  protected readonly soundFlatId = signal(DEFAULT_ALERT_SOUND_FLAT_ID);
  protected readonly playOnUp = signal(true);
  protected readonly playOnDown = signal(true);
  protected readonly playOnFlat = signal(false);
  protected readonly volumeUp = signal(
    snapAlertVolume(this.alertStore.preferences().globalVolume),
  );
  protected readonly volumeDown = signal(
    snapAlertVolume(this.alertStore.preferences().globalVolume),
  );
  protected readonly volumeFlat = signal(
    snapAlertVolume(this.alertStore.preferences().globalVolume),
  );
  protected readonly volumeReversal = signal(
    snapAlertVolume(this.alertStore.preferences().globalVolume),
  );
  protected readonly enabled = signal(true);
  protected readonly filters = signal<IndicatorFilter[]>([]);
  protected readonly filtersExpanded = signal(false);
  protected readonly groupId = signal<string | ''>('');
  protected readonly newGroupName = signal('');
  protected readonly creatingGroup = signal(false);
  protected readonly reversalEnabled = signal(false);
  protected readonly soundReversalId = signal(DEFAULT_ALERT_SOUND_REVERSAL_ID);
  protected readonly reversalPatterns = signal<ReversalPatternId[]>([]);
  protected readonly reversalOverridesDirection = signal(true);
  protected readonly reversalScanLoading = signal(false);
  protected readonly reversalScanResult = signal<ReversalKindCode | null>(null);

  protected readonly filterCheckLoading = signal(false);
  protected readonly filterCheckResults = signal<
    IndicatorFilterEvaluation[] | null
  >(null);
  protected readonly filterCheckPassed = signal<boolean | null>(null);
  protected readonly saving = signal(false);
  protected readonly saveError = signal<string | null>(null);

  private appliedEditAlertId: string | null = null;
  private appliedDraftSignature: string | null = null;

  protected readonly extraSymbolOption = computed(() => {
    const sym = this.symbol();
    const ex = this.exchangeId();
    if (!sym || !ex) return null;
    const inList = this.allWatchlistItems().some(
      (row) => row.symbol === sym && row.exchange_id === ex,
    );
    if (inList) return null;
    const exchangeLabel = this.exchange().trim() || 'chart';
    return {
      value: `${sym}|${ex}`,
      label: `${sym} · ${exchangeLabel}`,
    };
  });

  /** Current form volume for sound previews (library + pickers). */
  currentPreviewVolume(): number {
    if (this.playOnUp()) return this.volumeUp();
    if (this.playOnDown()) return this.volumeDown();
    if (this.playOnFlat()) return this.volumeFlat();
    if (this.reversalEnabled()) return this.volumeReversal();
    return this.alertStore.preferences().globalVolume;
  }

  protected readonly canSave = computed(() => {
    if (this.saving()) return false;
    const base =
      this.symbol().trim().length > 0 &&
      this.exchangeId() > 0 &&
      this.interval().trim().length > 0;
    if (!base) return false;
    if (this.reversalEnabled() && this.reversalPatterns().length === 0) {
      return false;
    }
    return true;
  });

  private draftSignature(draft: Partial<CandleSoundFormDraft> | null): string {
    if (!draft) return '';
    return JSON.stringify(draft);
  }

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      const editingId = this.editingAlert()?.id ?? null;
      const draft = this.initialDraft();
      if (editingId) {
        if (this.appliedEditAlertId !== editingId) {
          const alert = this.editingAlert();
          if (alert) {
            this.applyFromAlert(alert);
          }
          this.appliedEditAlertId = editingId;
          this.appliedDraftSignature = null;
        }
        return;
      }
      this.appliedEditAlertId = null;
      const signature = this.draftSignature(draft);
      if (draft && signature !== this.appliedDraftSignature) {
        this.applyDraft(draft);
        this.appliedDraftSignature = signature;
        return;
      }
      if (!draft && this.appliedDraftSignature !== '') {
        this.resetToDefaults();
        this.appliedDraftSignature = '';
      }
    });
  }

  protected onSymbolChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const item = this.allWatchlistItems().find(
      (row) => `${row.symbol}|${row.exchange_id}` === value,
    );
    if (!item) return;
    this.symbol.set(item.symbol);
    this.exchangeId.set(item.exchange_id);
    this.exchange.set(item.exchange);
    this.marketType.set(normalizeMarketType(item.market_type));
    if (!this.name().trim()) {
      this.name.set(`${item.symbol} ${this.interval()} candle`);
    }
  }

  protected symbolSelectValue(): string {
    const sym = this.symbol();
    const ex = this.exchangeId();
    if (!sym || !ex) return '';
    return `${sym}|${ex}`;
  }

  protected onIntervalChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.interval.set(value);
  }

  protected onCandleSourceChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const parsed = parseAlertCandleSource(value);
    if (parsed) {
      this.candleSource.set(parsed);
    }
  }

  protected onNameInput(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
  }

  protected onEnabledChange(event: Event): void {
    this.enabled.set((event.target as HTMLInputElement).checked);
  }

  protected onGroupChange(event: Event): void {
    this.groupId.set((event.target as HTMLSelectElement).value);
    this.creatingGroup.set(false);
  }

  protected onNewGroupInput(event: Event): void {
    this.newGroupName.set((event.target as HTMLInputElement).value);
  }

  protected startCreateGroup(): void {
    this.creatingGroup.set(true);
    this.groupId.set('');
    if (!this.newGroupName().trim()) {
      this.newGroupName.set('Scalp 3m');
    }
  }

  protected cancelCreateGroup(): void {
    this.creatingGroup.set(false);
    this.groupId.set('');
  }

  protected applyGroupPreset(name: string): void {
    this.creatingGroup.set(true);
    this.groupId.set('');
    this.newGroupName.set(name);
  }

  protected onFiltersChange(next: IndicatorFilter[]): void {
    this.filters.set(next);
    this.filterCheckResults.set(null);
    this.filterCheckPassed.set(null);
  }

  protected toggleFiltersSection(): void {
    this.filtersExpanded.update((v) => !v);
  }

  protected onReversalEnabledChange(enabled: boolean): void {
    this.reversalEnabled.set(enabled);
    this.reversalScanResult.set(null);
    if (enabled && !this.soundReversalId()) {
      this.soundReversalId.set(DEFAULT_ALERT_SOUND_REVERSAL_ID);
    }
  }

  protected onReversalPatternsChange(patterns: ReversalPatternId[]): void {
    this.reversalPatterns.set(patterns);
    this.reversalScanResult.set(null);
  }

  protected onReversalOverridesChange(value: boolean): void {
    this.reversalOverridesDirection.set(value);
  }

  protected async scanReversalNow(): Promise<void> {
    if (!this.canSave() || this.reversalPatterns().length === 0) return;
    this.reversalScanLoading.set(true);
    this.reversalScanResult.set(null);
    try {
      const candles = await firstValueFrom(
        this.chartService.getOhlc(
          this.symbol(),
          this.exchangeId(),
          this.marketType(),
          this.interval(),
          ALERT_OHLC_LIMIT,
        ),
      );
      const barIndex =
        candles.length >= 2
          ? candles.length - 2
          : Math.max(0, candles.length - 1);
      const match = detectReversalOnBar(
        candles,
        barIndex,
        this.reversalPatterns(),
      );
      this.reversalScanResult.set(match?.code ?? REVERSAL_KIND_NONE);
    } finally {
      this.reversalScanLoading.set(false);
    }
  }

  protected async checkFiltersNow(): Promise<void> {
    if (!this.canSave() || this.filters().length === 0) return;
    this.filterCheckLoading.set(true);
    this.filterCheckResults.set(null);
    this.filterCheckPassed.set(null);
    try {
      const candles = await firstValueFrom(
        this.chartService.getOhlc(
          this.symbol(),
          this.exchangeId(),
          this.marketType(),
          this.interval(),
          ALERT_OHLC_LIMIT,
        ),
      );
      const barIndex =
        candles.length >= 2
          ? candles.length - 2
          : Math.max(0, candles.length - 1);
      const { passed, results } = this.indicatorSnapshot.evaluateFilters(
        candles,
        this.filters(),
        barIndex,
      );
      this.filterCheckResults.set(results);
      this.filterCheckPassed.set(passed);
    } finally {
      this.filterCheckLoading.set(false);
    }
  }

  protected async save(): Promise<void> {
    if (!this.canSave()) return;

    this.saving.set(true);
    this.saveError.set(null);

    try {
      const reversalActive =
        this.reversalEnabled() && this.reversalPatterns().length > 0;

      let resolvedGroupId = this.groupId() || undefined;
      if (this.creatingGroup()) {
        const groupName = this.newGroupName().trim();
        if (groupName) {
          const group = await firstValueFrom(
            this.alertStore.createGroup$(groupName, this.groups().length % 5),
          );
          resolvedGroupId = group.id;
        }
      }

      const draft = buildCandleSoundAlertDraft({
        symbol: this.symbol(),
        exchangeId: this.exchangeId(),
        interval: this.interval(),
        marketType: this.marketType(),
        candleSource: this.candleSource(),
        name: this.name(),
        soundUpId: this.soundUpId(),
        soundDownId: this.soundDownId(),
        soundFlatId: this.soundFlatId(),
        playOnUp: this.playOnUp(),
        playOnDown: this.playOnDown(),
        playOnFlat: this.playOnFlat(),
        volumeUp: this.volumeUp(),
        volumeDown: this.volumeDown(),
        volumeFlat: this.volumeFlat(),
        volumeReversal: reversalActive ? this.volumeReversal() : undefined,
        enabled: this.enabled(),
        filters: this.filters(),
        soundReversalId: reversalActive ? this.soundReversalId() : undefined,
        reversalPatterns: reversalActive ? this.reversalPatterns() : [],
        reversalOverridesDirection: this.reversalOverridesDirection(),
        groupId: resolvedGroupId,
      });

      const editing = this.editingAlert();
      let saved: CandleSoundAlert;
      if (editing) {
        saved = (await firstValueFrom(
          this.alertStore.upsert$({
            ...editing,
            ...draft,
            id: editing.id,
            createdAt: editing.createdAt,
          }),
        )) as CandleSoundAlert;
      } else {
        saved = (await firstValueFrom(
          this.alertStore.create$(draft),
        )) as CandleSoundAlert;
      }
      this.saved.emit(saved);
    } catch (err: unknown) {
      this.saveError.set(
        err instanceof Error ? err.message : 'Failed to save alert',
      );
    } finally {
      this.saving.set(false);
    }
  }

  protected cancel(): void {
    this.cancelled.emit();
  }

  private applyFromAlert(alert: CandleSoundAlert): void {
    this.symbol.set(alert.symbol);
    this.exchangeId.set(alert.exchangeId);
    this.exchange.set('');
    this.marketType.set(normalizeMarketType(alert.marketType));
    this.interval.set(alert.interval);
    this.candleSource.set(
      parseAlertCandleSource(alert.candleSource) ?? alert.candleSource,
    );
    this.name.set(alert.name);
    this.soundUpId.set(resolveAlertSoundId(alert.soundUpId));
    this.soundDownId.set(resolveAlertSoundId(alert.soundDownId));
    this.soundFlatId.set(resolveAlertSoundId(alert.soundFlatId));
    this.playOnUp.set(alert.playOnUp);
    this.playOnDown.set(alert.playOnDown);
    this.playOnFlat.set(alert.playOnFlat);
    this.volumeUp.set(snapAlertVolume(alert.volumeUp));
    this.volumeDown.set(snapAlertVolume(alert.volumeDown));
    this.volumeFlat.set(snapAlertVolume(alert.volumeFlat));
    this.volumeReversal.set(
      snapAlertVolume(alert.volumeReversal ?? DEFAULT_ALERT_VOLUME),
    );
    this.enabled.set(alert.enabled);
    this.filters.set(alert.filters ?? []);
    this.filtersExpanded.set((alert.filters ?? []).length > 0);
    const patterns = alert.reversalPatterns ?? [];
    const hasReversal = Boolean(alert.soundReversalId) && patterns.length > 0;
    this.reversalEnabled.set(hasReversal);
    this.soundReversalId.set(
      resolveAlertSoundId(
        alert.soundReversalId ?? DEFAULT_ALERT_SOUND_REVERSAL_ID,
      ),
    );
    this.reversalPatterns.set(patterns);
    this.reversalOverridesDirection.set(
      alert.reversalOverridesDirection !== false,
    );
    this.reversalScanResult.set(null);
    this.groupId.set(alert.groupId ?? '');
    this.creatingGroup.set(false);
    this.newGroupName.set('');
    this.saveError.set(null);
  }

  private applyDraft(draft: Partial<CandleSoundFormDraft>): void {
    if (Object.keys(draft).length === 0) {
      this.resetToDefaults();
      return;
    }
    if (draft.symbol) this.symbol.set(draft.symbol);
    if (draft.exchangeId) this.exchangeId.set(draft.exchangeId);
    if (draft.exchange) this.exchange.set(draft.exchange);
    if (draft.marketType) {
      this.marketType.set(normalizeMarketType(draft.marketType));
    }
    if (draft.interval) this.interval.set(draft.interval);
    if (draft.candleSource) {
      this.candleSource.set(draft.candleSource);
    }
    if (draft.name) this.name.set(draft.name);
    if (draft.soundUpId) this.soundUpId.set(draft.soundUpId);
    if (draft.soundDownId) this.soundDownId.set(draft.soundDownId);
    if (draft.soundFlatId) this.soundFlatId.set(draft.soundFlatId);
    if (draft.playOnUp !== undefined) this.playOnUp.set(draft.playOnUp);
    if (draft.playOnDown !== undefined) this.playOnDown.set(draft.playOnDown);
    if (draft.playOnFlat !== undefined) this.playOnFlat.set(draft.playOnFlat);
    if (draft.volumeUp !== undefined) {
      this.volumeUp.set(snapAlertVolume(draft.volumeUp));
    }
    if (draft.volumeDown !== undefined) {
      this.volumeDown.set(snapAlertVolume(draft.volumeDown));
    }
    if (draft.volumeFlat !== undefined) {
      this.volumeFlat.set(snapAlertVolume(draft.volumeFlat));
    }
    if (draft.volumeReversal !== undefined) {
      this.volumeReversal.set(snapAlertVolume(draft.volumeReversal));
    }
    if (draft.enabled !== undefined) this.enabled.set(draft.enabled);
  }

  private resetToDefaults(): void {
    this.symbol.set('');
    this.exchangeId.set(0);
    this.exchange.set('');
    this.marketType.set(DEFAULT_MARKET_TYPE);
    this.interval.set('3m');
    this.candleSource.set(DEFAULT_ALERT_CANDLE_SOURCE);
    this.name.set('');
    this.soundUpId.set(DEFAULT_ALERT_SOUND_UP_ID);
    this.soundDownId.set(DEFAULT_ALERT_SOUND_DOWN_ID);
    this.soundFlatId.set(DEFAULT_ALERT_SOUND_FLAT_ID);
    this.playOnUp.set(true);
    this.playOnDown.set(true);
    this.playOnFlat.set(false);
    const defaultVolume = snapAlertVolume(
      this.alertStore.preferences().globalVolume,
    );
    this.volumeUp.set(defaultVolume);
    this.volumeDown.set(defaultVolume);
    this.volumeFlat.set(defaultVolume);
    this.volumeReversal.set(defaultVolume);
    this.enabled.set(true);
    this.filters.set([]);
    this.filtersExpanded.set(false);
    this.reversalEnabled.set(false);
    this.soundReversalId.set(DEFAULT_ALERT_SOUND_REVERSAL_ID);
    this.reversalPatterns.set([]);
    this.reversalOverridesDirection.set(true);
    this.reversalScanLoading.set(false);
    this.reversalScanResult.set(null);
    this.groupId.set('');
    this.creatingGroup.set(false);
    this.newGroupName.set('');
    this.filterCheckResults.set(null);
    this.filterCheckPassed.set(null);
  }
}
