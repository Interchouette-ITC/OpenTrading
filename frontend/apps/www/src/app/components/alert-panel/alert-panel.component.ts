// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { CssVarsDirective } from '../../core/directives/css-vars.directive';
import { AlertStoreService } from '../../core/alerts/alert-store.service';
import { AlertAudioService } from '../../core/alerts/alert-audio.service';
import { AlertDiagnosticsService } from '../../core/alerts/alert-diagnostics.service';
import { AlertSoundsModalService } from '../../core/alerts/alert-sounds-modal.service';
import { ChartSelectionService } from '../../core/chart/load/chart-selection.service';
import { ChartIntervalService } from '../../core/chart/load/chart-interval.service';
import { CenterSectionsLayoutService } from '../../core/shell/center-sections-layout.service';
import { PriceCandleModeService } from '../../core/chart/price/price-candle-mode.service';
import {
  alertCandleSourceLabel,
  primaryPriceSectionCandleMode,
} from '../../core/alerts/alert-candle-source.util';
import type {
  AlertFiringRecord,
  AlertAudioSkipReason,
  CandleSoundAlert,
} from '../../core/types/alert.types';
import { describeIndicatorFilters } from '../../core/alerts/alert-filter-label.util';
import { describeReversalPatterns } from '../../core/constants/alert-reversal.constants';
import {
  findLastFiringForAlert,
  firingHistoryView,
} from '../../core/alerts/alert-firing-label.util';
import { getWatchlistColorIndex } from '../../core/market/watchlist-color.util';
import { CandleSoundAlertFormComponent } from './candle-sound-alert-form/candle-sound-alert-form.component';
import type { CandleSoundFormDraft } from './candle-sound-alert-form/candle-sound-alert-form.component';
import { AssetIconComponent } from '../asset-icon/asset-icon.component';
import { ExchangeLogoComponent } from '../exchange-logo/exchange-logo.component';
import { symbolToBase } from '../../core/market/asset-name.util';
import {
  formatAlertVolumePercent,
  formatCandleAlertVolumeLabel,
  volumeForCandleAlertFire,
} from '../../core/alerts/alert-volume.util';
import { DEFAULT_ALERT_RECENT_EXPANDED } from '../../core/constants/alert.constants';
import { ALERT_RECENT_EXPANDED_STORAGE_KEY } from '../../core/constants/storage-keys';
import { WidgetbarLayoutService } from '../../core/shell/widgetbar-layout.service';
import { armSectionHeaderGesture } from '../../core/shell/section-header-gesture.util';
import {
  ALERT_RECENT_COLLAPSED_HEIGHT_REM,
  ALERT_RECENT_MIN_HEIGHT_REM,
  DEFAULT_ALERT_RECENT_HEIGHT_REM,
  LAYOUT_REM_BASE_PX,
} from '../../core/constants/first-load.defaults';

type FormMode = 'hidden' | 'create' | 'edit' | 'quickAdd';
type GroupFilter = 'all' | 'ungrouped' | string;

interface AlertAudioBanner {
  kind: AlertAudioSkipReason;
  message: string;
  actionLabel: string | null;
}

/**
 * Alert list, recent firings layout, and alert form host.
 */
@Component({
  selector: 'app-alert-panel',
  imports: [
    CommonModule,
    CandleSoundAlertFormComponent,
    AssetIconComponent,
    ExchangeLogoComponent,
    CssVarsDirective,
  ],
  templateUrl: './alert-panel.component.html',
  styleUrl: './alert-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertPanelComponent implements AfterViewInit, OnDestroy {
  private readonly alertStore = inject(AlertStoreService);
  private readonly alertAudio = inject(AlertAudioService);
  private readonly alertDiagnostics = inject(AlertDiagnosticsService);
  private readonly alertSoundsModal = inject(AlertSoundsModalService);
  private readonly chartSelection = inject(ChartSelectionService);
  private readonly chartInterval = inject(ChartIntervalService);
  private readonly centerSectionsLayout = inject(CenterSectionsLayoutService);
  private readonly priceCandleModeService = inject(PriceCandleModeService);
  private readonly widgetbarLayout = inject(WidgetbarLayoutService);

  private readonly panelPageRef =
    viewChild<ElementRef<HTMLElement>>('alertPanelPage');

  private recentResizing = false;
  private recentResizePageEl: HTMLElement | null = null;
  private recentResizeMoveListener: ((e: MouseEvent) => void) | null = null;
  private recentResizeUpListener: (() => void) | null = null;

  protected readonly alerts = this.alertStore.alerts;
  protected readonly groups = this.alertStore.groups;
  protected readonly candleAlerts = this.alertStore.candleSoundAlerts;
  protected readonly preferences = this.alertStore.preferences;
  protected readonly history = this.alertStore.history;
  protected readonly storeLoading = this.alertStore.isLoading;
  protected readonly storeError = this.alertStore.errorState;
  protected readonly alertDebugEnabled = computed(() =>
    this.alertDiagnostics.isEnabled(),
  );
  protected readonly alertDebugLive = this.alertDiagnostics.liveStatus;

  protected readonly audioBlockBanner = computed(
    (): AlertAudioBanner | null => {
      const state = this.alertAudio.blockState();
      if (!state.blockReason) {
        return null;
      }
      switch (state.blockReason) {
        case 'muted':
          return {
            kind: 'muted',
            message: 'All alert sounds are muted.',
            actionLabel: 'Unmute',
          };
        case 'tab_hidden':
          return {
            kind: 'tab_hidden',
            message:
              'Alert sounds pause while this tab is hidden (Pause when hidden is on).',
            actionLabel: null,
          };
        case 'audio_locked':
          return null;
        default:
          return null;
      }
    },
  );

  /** Initializes the alert store and reacts to recent-layout changes. */
  constructor() {
    this.alertStore.ensureInitialized();
    this.alertAudio.ensureGlobalUnlock();
    effect(() => {
      this.recentCount();
      this.recentExpanded();
      queueMicrotask(() => this.normalizeLayoutRems());
    });
  }

  @HostListener('pointerdown')
  protected onPanelPointerDown(): void {
    this.alertAudio.unlock();
  }

  /** Loads persisted recent height and normalizes layout. */
  ngAfterViewInit(): void {
    this.recentHeightRem.set(this.widgetbarLayout.getAlertRecentHeightRem());
    queueMicrotask(() => this.normalizeLayoutRems());
  }

  /** Stops an in-progress recent-section resize. */
  ngOnDestroy(): void {
    this.stopRecentResize();
  }

  protected readonly recentHeightRem = signal(DEFAULT_ALERT_RECENT_HEIGHT_REM);
  protected readonly recentMinSlotRem = ALERT_RECENT_MIN_HEIGHT_REM;

  /** Recent row height; 0 when the form is shown or history is empty. */
  protected readonly recentSlotRem = computed(() => {
    if (this.showForm() || this.recentCount() === 0) {
      return 0;
    }
    return this.recentExpanded()
      ? this.recentHeightRem()
      : ALERT_RECENT_COLLAPSED_HEIGHT_REM;
  });

  protected readonly formMode = signal<FormMode>('hidden');
  protected readonly editingAlert = signal<CandleSoundAlert | null>(null);
  protected readonly formDraft = signal<Partial<CandleSoundFormDraft> | null>(
    null,
  );
  private readonly formRef = viewChild(CandleSoundAlertFormComponent);
  protected readonly groupFilter = signal<GroupFilter>('all');
  protected readonly recentExpanded = signal(
    AlertPanelComponent.readRecentExpanded(),
  );

  protected readonly showForm = computed(() => this.formMode() !== 'hidden');

  protected readonly recentCount = computed(() => this.history().length);

  protected readonly recentLatestEntry = computed(() => {
    const entries = this.history();
    return entries.length > 0 ? entries[0] : undefined;
  });

  protected readonly chartSelectionView = computed(() =>
    this.chartSelection.selection(),
  );

  protected readonly chartPairBase = computed(() => {
    const symbol = this.chartSelectionView()?.symbol;
    return symbol ? symbolToBase(symbol) : '';
  });

  protected readonly isCreateFormActive = computed(
    () => this.formMode() === 'create',
  );

  protected readonly isQuickAddFormActive = computed(
    () => this.formMode() === 'quickAdd',
  );

  protected readonly filteredCandleAlerts = computed(() => {
    const filter = this.groupFilter();
    const alerts = this.candleAlerts();
    if (filter === 'all') return alerts;
    if (filter === 'ungrouped') {
      return alerts.filter((a) => !a.groupId);
    }
    return alerts.filter((a) => a.groupId === filter);
  });

  protected readonly activeGroup = computed(() => {
    const filter = this.groupFilter();
    if (filter === 'all' || filter === 'ungrouped') return null;
    return this.groups().find((g) => g.id === filter) ?? null;
  });

  protected readonly showGroupBar = computed(
    () =>
      this.groups().length > 0 ||
      this.candleAlerts().some((alert) => Boolean(alert.groupId)),
  );

  @HostListener('document:keydown', ['$event'])
  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (
      event.key.toLowerCase() !== 'm' ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    ) {
      return;
    }
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable
    ) {
      return;
    }
    event.preventDefault();
    this.toggleMute();
  }

  protected toggleMute(): void {
    this.alertAudio.unlock();
    const prefs = this.preferences();
    this.alertStore.updatePreferences({ globalMute: !prefs.globalMute });
  }

  protected onAudioBannerAction(kind: AlertAudioSkipReason): void {
    if (kind === 'muted') {
      this.toggleMute();
      return;
    }
    if (kind === 'audio_locked') {
      this.alertAudio.unlock();
      void this.alertAudio.test('tone-01-lumen', { volumeOverride: 0.01 });
    }
  }

  protected retryStoreLoad(): void {
    this.alertStore.retryLoad();
  }

  protected formatAlertVolume(volume: number): number {
    return formatAlertVolumePercent(volume);
  }

  protected volumeLabelForAlert(alert: CandleSoundAlert): string {
    return formatCandleAlertVolumeLabel(alert);
  }

  protected candleSourceLabel(alert: CandleSoundAlert): string {
    return alertCandleSourceLabel(alert.candleSource);
  }

  protected openSoundLibrary(): void {
    this.alertAudio.unlock();
    const form = this.formRef();
    const previewVolume =
      this.showForm() && form ? form.currentPreviewVolume() : undefined;
    this.alertSoundsModal.open({ previewVolume });
  }

  protected openCreateForm(): void {
    if (this.formMode() === 'create') {
      this.closeForm();
      return;
    }
    this.editingAlert.set(null);
    this.formDraft.set({
      candleSource: primaryPriceSectionCandleMode(
        this.centerSectionsLayout.sections(),
        this.priceCandleModeService.modes(),
      ),
    });
    this.formMode.set('create');
  }

  protected openQuickAddFromChart(): void {
    if (this.formMode() === 'quickAdd') {
      this.closeForm();
      return;
    }
    const selection = this.chartSelection.selection();
    if (!selection) return;
    this.editingAlert.set(null);
    this.formDraft.set({
      symbol: selection.symbol,
      exchangeId: selection.exchangeId,
      exchange: selection.exchange,
      marketType: selection.marketType,
      interval: this.chartInterval.apiInterval(),
      candleSource: primaryPriceSectionCandleMode(
        this.centerSectionsLayout.sections(),
        this.priceCandleModeService.modes(),
      ),
      name: `${selection.symbol} ${this.chartInterval.apiInterval()} candle`,
    });
    this.formMode.set('quickAdd');
  }

  protected canQuickAddFromChart(): boolean {
    return this.chartSelection.hasSelection();
  }

  protected openEditForm(alert: CandleSoundAlert): void {
    this.editingAlert.set(alert);
    this.formDraft.set(null);
    this.formMode.set('edit');
  }

  protected closeForm(): void {
    this.formMode.set('hidden');
    this.editingAlert.set(null);
    this.formDraft.set(null);
  }

  protected onFormSaved(): void {
    this.closeForm();
  }

  protected setGroupFilter(filter: GroupFilter): void {
    this.groupFilter.set(filter);
  }

  protected isGroupFilterActive(filter: GroupFilter): boolean {
    return this.groupFilter() === filter;
  }

  protected groupLabelForAlert(alert: CandleSoundAlert): string | null {
    if (!alert.groupId) return null;
    return this.groups().find((g) => g.id === alert.groupId)?.name ?? null;
  }

  protected groupColorIndexForAlert(alert: CandleSoundAlert): number | null {
    if (!alert.groupId) return null;
    const group = this.groups().find((g) => g.id === alert.groupId);
    if (!group) return null;
    return getWatchlistColorIndex({ color_index: group.colorIndex });
  }

  protected bulkEnableGroup(): void {
    const group = this.activeGroup();
    if (!group) return;
    this.alertStore.setGroupEnabled(group.id, true);
  }

  protected bulkDisableGroup(): void {
    const group = this.activeGroup();
    if (!group) return;
    this.alertStore.setGroupEnabled(group.id, false);
  }

  protected toggleEnabled(alert: CandleSoundAlert): void {
    this.alertStore.setEnabled(alert.id, !alert.enabled);
  }

  protected removeAlert(alert: CandleSoundAlert): void {
    this.alertStore.remove(alert.id);
  }

  protected testDirectionSound(
    alert: CandleSoundAlert,
    direction: 'up' | 'down' | 'flat',
  ): void {
    this.alertAudio.unlock();
    const enabled =
      direction === 'up'
        ? alert.playOnUp
        : direction === 'down'
          ? alert.playOnDown
          : alert.playOnFlat;
    if (!enabled) return;
    const soundId =
      direction === 'up'
        ? alert.soundUpId
        : direction === 'down'
          ? alert.soundDownId
          : alert.soundFlatId;
    this.alertAudio.play(soundId, {
      force: true,
      volumeOverride: volumeForCandleAlertFire(alert, direction, false),
    });
  }

  protected testReversalSound(alert: CandleSoundAlert): void {
    if (!alert.soundReversalId) return;
    this.alertAudio.unlock();
    this.alertAudio.play(alert.soundReversalId, {
      force: true,
      volumeOverride: volumeForCandleAlertFire(alert, 'up', true),
    });
  }

  protected hasReversalSounds(alert: CandleSoundAlert): boolean {
    return (
      Boolean(alert.soundReversalId) &&
      (alert.reversalPatterns?.length ?? 0) > 0
    );
  }

  protected formatLastFired(iso?: string): string {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return '—';
    }
  }

  protected formatOpenTimeMs(openTimeMs: number | null | undefined): string {
    if (openTimeMs == null) return '—';
    try {
      return new Date(openTimeMs).toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '—';
    }
  }

  protected debugMatchLabel(match: boolean | null): string {
    if (match === true) return 'aligned';
    if (match === false) return 'mismatch';
    return '—';
  }

  protected lastFiringEntry(alertId: string): AlertFiringRecord | undefined {
    return findLastFiringForAlert(this.history(), alertId);
  }

  protected historyView(entry: AlertFiringRecord) {
    return firingHistoryView(entry);
  }

  protected clearHistory(): void {
    this.alertStore.clearHistory();
  }

  protected toggleRecentExpanded(): void {
    const next = !this.recentExpanded();
    this.recentExpanded.set(next);
    if (typeof localStorage === 'undefined') {
      return;
    }
    localStorage.setItem(ALERT_RECENT_EXPANDED_STORAGE_KEY, next ? '1' : '0');
  }

  private static readRecentExpanded(): boolean {
    if (typeof localStorage === 'undefined') {
      return DEFAULT_ALERT_RECENT_EXPANDED;
    }
    const raw = localStorage.getItem(ALERT_RECENT_EXPANDED_STORAGE_KEY);
    if (raw === null) {
      return DEFAULT_ALERT_RECENT_EXPANDED;
    }
    return raw === '1';
  }

  protected removeHistoryEntry(entry: AlertFiringRecord): void {
    this.alertStore.removeHistoryEntry(entry.id);
  }

  protected filterSummary(alert: CandleSoundAlert): string | null {
    const filters = alert.filters ?? [];
    if (filters.length === 0) return null;
    return describeIndicatorFilters(filters);
  }

  protected reversalSummary(alert: CandleSoundAlert): string | null {
    const patterns = alert.reversalPatterns ?? [];
    if (!alert.soundReversalId || patterns.length === 0) return null;
    return describeReversalPatterns(patterns);
  }

  /**
   * Recent chrome: click toggles expand; drag past threshold resizes
   * (does not toggle).
   */
  protected onRecentHeadMouseDown(event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    armSectionHeaderGesture({
      startEvent: event,
      onDragStart: (start) => this.startListRecentResize(start),
      onClick: () => this.toggleRecentExpanded(),
    });
  }

  protected startListRecentResize(event: MouseEvent): void {
    event.preventDefault();
    this.recentResizing = true;
    const target = event.currentTarget as HTMLElement | null;
    this.recentResizePageEl =
      target?.closest('.alert-panel--resizable') ??
      this.panelPageRef()?.nativeElement ??
      null;
    if (!this.recentResizePageEl && event.target instanceof Element) {
      this.recentResizePageEl = event.target.closest('.alert-panel--resizable');
    }
    this.recentResizeMoveListener = (e: MouseEvent) =>
      this.onRecentResizeMove(e);
    this.recentResizeUpListener = () => this.stopRecentResize();
    window.addEventListener('mousemove', this.recentResizeMoveListener);
    window.addEventListener('mouseup', this.recentResizeUpListener);
  }

  /** Clamps expanded recent height to the panel (no list floor). */
  private normalizeLayoutRems(): void {
    const page =
      this.panelPageRef()?.nativeElement ?? this.recentResizePageEl ?? null;
    if (!page) return;
    const pageHeightPx = page.getBoundingClientRect().height;
    if (pageHeightPx <= 0) return;
    if (this.recentCount() === 0) return;

    const pageRem = this.pxToRem(pageHeightPx);
    const fixedRem = this.fixedChromeRem(page);

    if (this.recentExpanded()) {
      let recentRem = this.recentHeightRem();
      const maxRecent = pageRem - fixedRem;
      if (maxRecent >= ALERT_RECENT_MIN_HEIGHT_REM) {
        recentRem = Math.min(recentRem, maxRecent);
      }
      recentRem = Math.max(ALERT_RECENT_MIN_HEIGHT_REM, recentRem);
      this.recentHeightRem.set(recentRem);
    }
  }

  private onRecentResizeMove(event: MouseEvent): void {
    if (!this.recentResizing || !this.recentResizePageEl) return;
    const page = this.recentResizePageEl;
    const rect = page.getBoundingClientRect();
    const pageHeight = rect.height;
    if (pageHeight <= 0) return;

    const newRecentRem = this.clampRecentRem(
      this.pxToRem(rect.bottom - event.clientY),
      page,
      pageHeight,
    );
    this.recentHeightRem.set(newRecentRem);
  }

  private stopRecentResize(): void {
    this.recentResizing = false;
    this.recentResizePageEl = null;
    if (this.recentResizeMoveListener) {
      window.removeEventListener('mousemove', this.recentResizeMoveListener);
      this.recentResizeMoveListener = null;
    }
    if (this.recentResizeUpListener) {
      window.removeEventListener('mouseup', this.recentResizeUpListener);
      this.recentResizeUpListener = null;
    }
    this.widgetbarLayout.saveAlertRecentHeightRem(this.recentHeightRem());
  }

  private clampRecentRem(
    rem: number,
    page: HTMLElement,
    pageHeightPx: number,
  ): number {
    const minRem = ALERT_RECENT_MIN_HEIGHT_REM;
    const pageRem = this.pxToRem(pageHeightPx);
    const maxRem = pageRem - this.fixedChromeRem(page);
    if (maxRem < minRem) {
      return minRem;
    }
    return Math.min(maxRem, Math.max(minRem, rem));
  }

  /** Toolbar + handle rem occupied outside the recent slot. */
  private fixedChromeRem(page: HTMLElement): number {
    return (
      this.pxToRem(this.handleHeightPx(page)) +
      this.pxToRem(this.toolbarHeightPx(page))
    );
  }

  private pxToRem(px: number): number {
    return px / LAYOUT_REM_BASE_PX;
  }

  private handleHeightPx(page: HTMLElement): number {
    const handle = page.querySelector('.alert-panel__handle');
    return handle instanceof HTMLElement ? handle.offsetHeight : 0;
  }

  private toolbarHeightPx(page: HTMLElement): number {
    const toolbar = page.querySelector('.alert-panel__toolbar');
    return toolbar instanceof HTMLElement ? toolbar.offsetHeight : 0;
  }
}
