// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, NgZone, inject, signal } from '@angular/core';
import type { IChartApi, ISeriesApi, UTCTimestamp } from 'lightweight-charts';
import type { LogicalRange } from './chart-logical-range.util';

export type { LogicalRange };
import {
  computeExtendedLogicalRangeForAddedBars,
  VIEWPORT_LIVE_EDGE_TOLERANCE,
} from './chart-logical-range.util';
import { visibleTimeRangesEqual, type VisibleTimeRange } from '../sync';
import {
  buildLiveEdgeLogicalRange,
  buildViewportCarry,
  resolveViewportCarryTarget,
  type ChartViewportCarry,
  type ResolvedViewportCarryTarget,
} from './chart-viewport-carry.util';
import { CHART_LOAD_SETTLE_MAX_ATTEMPTS } from '../../constants/chart-load.constants';
import { CHART_RIGHT_OFFSET_BARS } from '../../constants/chart.constants';
import { chartContainerHasLayout } from '../load/chart-container-ready.util';
import { chartLoadDiagnostics } from '../load/chart-load-diagnostics';
import {
  snapshotChartViewport,
  type ChartViewportSnapshot,
} from '../load/chart-load-diagnostics-snapshot';
import {
  applyStackCrosshairDomUpdate,
  attachStackCrosshairPointerBinding,
  resolveStackCrosshairFromPointer,
  shouldHandleStackCrosshairPointer,
  type StackCrosshairDomState,
} from './chart-stack-crosshair-binding.util';
import type { IndicatorMainSeries } from '../indicators/indicator-pane-recipe';

type PriceScaleSeries =
  | ISeriesApi<'Line'>
  | ISeriesApi<'Candlestick'>
  | ISeriesApi<'Histogram'>
  | IndicatorMainSeries;

function formatLogicalRangeForLog(range: LogicalRange | null): string {
  if (!range) {
    return 'null';
  }
  return `[${range.from},${range.to}]`;
}

interface ChartEntry {
  getChart: () => IChartApi | null;
  getBarCount: () => number;
  getSeriesLength?: () => number | null;
  getMainSeries?: () => PriceScaleSeries | null;
  getChartContainer?: () => HTMLElement | null;
}

/**
 * Syncs visible time-scale across all registered chart panes. Each pane has a
 * unique sync id; panning one pane moves every other pane in the layout.
 */
@Injectable({ providedIn: 'root' })
export class ChartTimeScaleSyncService {
  /** Stack overlay X in px; updated on pointer move. */
  readonly stackCrosshairX = signal<number | null>(null);

  private readonly ngZone = inject(NgZone);

  private readonly registry = new Map<string, ChartEntry>();
  private stackContainer: (() => HTMLElement | null) | null = null;
  private crosshairElement: (() => HTMLElement | null) | null = null;
  private referencePaneId: (() => string | null) | null = null;
  private shouldIgnorePointer: (() => boolean) | null = null;
  private stackPointerDetach: (() => void) | null = null;
  private readonly stackCrosshairDomState: StackCrosshairDomState = {
    lastAppliedX: null,
  };
  private lastCandleRange: LogicalRange | null = null;
  private lastVisibleTimeRange: VisibleTimeRange | null = null;
  private viewportCarry: ChartViewportCarry | null = null;
  private resolvedCarryTarget: ResolvedViewportCarryTarget | null = null;
  private readonly viewportCarryAppliedPanes = new Set<string>();
  private applyingSyncFromId: string | null = null;
  private applyingClearTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly ignoreNextRangeChange = new Set<string>();
  private syncPaused = false;
  private rangePropagationSuppressDepth = 0;
  private pendingRangeChange: { chartId: string; range: LogicalRange } | null =
    null;
  private liveTickPending: {
    tickId: number;
    prevCount: number;
    newCount: number;
    tailOpenTimeMs: number;
    prevTailOpenTimeMs: number;
    barIntervalSec: number;
    startCandleRange: LogicalRange | null;
    startVisibleTimeRange: VisibleTimeRange | null;
  } | null = null;
  private liveTickReadyPanes = new Set<string>();
  private liveTickCommitAttempt = 0;
  private liveTickCommitRafId: number | null = null;
  private liveTickVerifyRafId: number | null = null;

  /** Sets syncPaused and logs when diagnostics are enabled. */
  pauseSync(): void {
    this.syncPaused = true;
    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('sync_pause', { syncPaused: true });
    }
  }

  /** Returns the syncPaused flag. */
  isPaused(): boolean {
    return this.syncPaused;
  }

  /** Clears syncPaused when it was previously set. */
  resumeSync(): void {
    if (!this.syncPaused) {
      return;
    }
    this.syncPaused = false;
    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('sync_resume', { syncPaused: false });
    }
  }

  /** Returns all pane ids registered for time-scale sync. */
  getRegisteredPaneIds(): string[] {
    return [...this.registry.keys()];
  }

  /** Returns registered pane ids that have chart layout and count toward settle. */
  getSettleExpectedPaneIds(): string[] {
    return this.getRegisteredPaneIds().filter((id) => {
      const container = this.getChartContainer(id);
      if (container != null) {
        return chartContainerHasLayout(container);
      }
      const chart = this.getChart(id);
      if (!chart) {
        return false;
      }
      const el =
        typeof (chart as { chartElement?: () => HTMLElement }).chartElement ===
        'function'
          ? (chart as { chartElement: () => HTMLElement }).chartElement()
          : null;
      if (el != null) {
        return chartContainerHasLayout(el);
      }
      // Registered with a live chart but no container accessor: include.
      return true;
    });
  }

  /** Returns the IChartApi for a registered pane id, or null. */
  getChart(chartId: string): IChartApi | null {
    return this.registry.get(chartId)?.getChart() ?? null;
  }

  /** Returns the container element for a registered pane id, or null. */
  getChartContainer(chartId: string): HTMLElement | null {
    return this.registry.get(chartId)?.getChartContainer?.() ?? null;
  }

  /** Binds stack overlay crosshair to the reference pane (capture-phase pointer). */
  bindStackCrosshair(
    stackContainer: () => HTMLElement | null,
    crosshairElement: () => HTMLElement | null,
    referencePaneId: () => string | null,
    shouldIgnorePointer?: () => boolean,
  ): void {
    this.stackContainer = stackContainer;
    this.crosshairElement = crosshairElement;
    this.referencePaneId = referencePaneId;
    this.shouldIgnorePointer = shouldIgnorePointer ?? null;
    this.refreshStackCrosshairPointerBinding();
  }

  /** Clears stack crosshair bindings and hides the overlay line. */
  detachStackCrosshair(): void {
    this.stackContainer = null;
    this.crosshairElement = null;
    this.referencePaneId = null;
    this.shouldIgnorePointer = null;
    this.refreshStackCrosshairPointerBinding();
    this.applyStackCrosshairDom(null);
  }

  /** Hides the stack crosshair overlay without removing pointer bindings. */
  clearStackCrosshairX(): void {
    this.applyStackCrosshairDom(null);
  }

  private refreshStackCrosshairPointerBinding(): void {
    this.detachStackPointerListeners();
    const container = this.stackContainer?.();
    if (!container) {
      return;
    }
    this.stackPointerDetach = attachStackCrosshairPointerBinding(
      container,
      {
        onPointerMove: (clientX) =>
          this.updateStackCrosshairFromPointer(clientX),
        onPointerLeave: () => this.applyStackCrosshairDom(null),
      },
      (fn) => this.ngZone.runOutsideAngular(fn),
    );
  }

  private detachStackPointerListeners(): void {
    this.stackPointerDetach?.();
    this.stackPointerDetach = null;
  }

  private updateStackCrosshairFromPointer(clientX: number): void {
    if (
      !shouldHandleStackCrosshairPointer(this.shouldIgnorePointer?.() ?? false)
    ) {
      this.applyStackCrosshairDom(null);
      return;
    }
    const paneId = this.referencePaneId?.() ?? null;
    const x = resolveStackCrosshairFromPointer(clientX, {
      paneId,
      stackContainer: this.stackContainer?.() ?? null,
      chartContainer: paneId != null ? this.getChartContainer(paneId) : null,
      chart: paneId != null ? this.getChart(paneId) : null,
    });
    this.applyStackCrosshairDom(x);
  }

  private applyStackCrosshairDom(x: number | null): void {
    const changed = applyStackCrosshairDomUpdate(
      this.crosshairElement?.() ?? null,
      x,
      this.stackCrosshairDomState,
    );
    if (changed) {
      this.stackCrosshairX.set(x);
    }
  }

  /** Read-only viewport snapshot for every registered candle pane. */
  snapshotAllPaneAlignments(fallbackCandleCount = 0): ChartViewportSnapshot[] {
    const snapshots: ChartViewportSnapshot[] = [];
    for (const paneId of this.registry.keys()) {
      const entry = this.registry.get(paneId);
      const chart = entry?.getChart() ?? null;
      const candleCount = entry?.getBarCount() ?? fallbackCandleCount;
      const seriesLength = entry?.getSeriesLength?.() ?? null;
      const mainSeries = entry?.getMainSeries?.() ?? null;
      const priceScaleWidth = mainSeries?.priceScale().width() ?? null;
      snapshots.push(
        snapshotChartViewport(
          paneId,
          chart,
          candleCount,
          seriesLength,
          priceScaleWidth,
          mainSeries,
        ),
      );
    }
    return snapshots;
  }

  /** Clears lastCandleRange and lastVisibleTimeRange. */
  clearAuthoritativeRange(): void {
    this.lastCandleRange = null;
    this.lastVisibleTimeRange = null;
  }

  /** Clears pending `viewportCarry` and any resolved carry state. */
  clearViewportCarry(): void {
    this.viewportCarry = null;
    this.clearResolvedViewportCarryState();
  }

  /** True when interval carry is pending or partially applied. */
  hasPendingViewportCarry(): boolean {
    return this.viewportCarry !== null || this.resolvedCarryTarget !== null;
  }

  /** True when carry was resolved but some panes have not received it yet. */
  needsViewportCarryFallback(paneIds: readonly string[]): boolean {
    if (!this.hasPendingViewportCarry()) {
      return false;
    }
    return paneIds.some((id) => !this.viewportCarryAppliedPanes.has(id));
  }

  /** Clears resolved carry after load settle; keeps authoritative ranges. */
  finishViewportCarryLoad(): void {
    this.clearResolvedViewportCarryState();
  }

  private clearResolvedViewportCarryState(): void {
    this.resolvedCarryTarget = null;
    this.viewportCarryAppliedPanes.clear();
  }

  /** Stores current logical/time viewport into `viewportCarry`. */
  captureViewportCarryForIntervalChange(): void {
    this.clearResolvedViewportCarryState();
    const range = this.lastCandleRange ?? this.getReferenceCandleLogicalRange();
    if (!range) {
      this.viewportCarry = null;
      return;
    }
    const barCount = this.getMaxRegisteredBarCount();
    if (barCount <= 0) {
      this.viewportCarry = null;
      return;
    }
    this.viewportCarry = buildViewportCarry(
      range,
      barCount,
      this.lastVisibleTimeRange ?? this.getReferenceVisibleTimeRange(),
      CHART_RIGHT_OFFSET_BARS,
    );
  }

  /** Applies pending carry to one pane right after setData; resolves carry on first call. */
  applyPendingViewportCarryToPane(
    paneId: string,
    candleCount: number,
  ): boolean {
    if (!this.viewportCarry && !this.resolvedCarryTarget) {
      return false;
    }
    if (!this.ensureResolvedCarryTarget(candleCount)) {
      return false;
    }
    if (this.viewportCarryAppliedPanes.has(paneId)) {
      return true;
    }
    if (!this.applyResolvedCarryTargetToPane(paneId, candleCount)) {
      return false;
    }
    this.viewportCarryAppliedPanes.add(paneId);
    return true;
  }

  /** Applies carry to all panes (settle-authoritative); returns logical range used. */
  applyViewportCarry(
    paneIds: readonly string[],
    candleCount: number,
  ): LogicalRange | null {
    if (paneIds.length === 0 || !this.hasPendingViewportCarry()) {
      return null;
    }
    if (!this.ensureResolvedCarryTarget(candleCount)) {
      return null;
    }

    for (const paneId of paneIds) {
      if (this.applyResolvedCarryTargetToPane(paneId, candleCount)) {
        this.viewportCarryAppliedPanes.add(paneId);
      }
    }

    const target = this.resolvedCarryTarget;
    if (!target) {
      return this.lastCandleRange;
    }

    if (target.mode === 'time') {
      if (chartLoadDiagnostics.isEnabled()) {
        chartLoadDiagnostics.log('sync_viewport_carry_time', {
          timeRange: target.timeRange,
          logicalRange: this.lastCandleRange,
          paneIds: [...paneIds],
        });
      }
      return this.lastCandleRange;
    }

    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('sync_viewport_carry_live_edge', {
        logicalRange: target.range,
        rightOffsetBars: Math.max(
          CHART_RIGHT_OFFSET_BARS,
          target.range.to - (candleCount - 1),
        ),
        paneIds: [...paneIds],
      });
    }
    return target.range;
  }

  private ensureResolvedCarryTarget(candleCount: number): boolean {
    if (this.resolvedCarryTarget) {
      return true;
    }
    if (!this.viewportCarry) {
      return false;
    }
    const resolved = resolveViewportCarryTarget(
      this.viewportCarry,
      candleCount,
      CHART_RIGHT_OFFSET_BARS,
    );
    this.viewportCarry = null;
    if (!resolved) {
      return false;
    }
    this.resolvedCarryTarget = resolved;
    return true;
  }

  private applyResolvedCarryTargetToPane(
    paneId: string,
    candleCount: number,
  ): boolean {
    const target = this.resolvedCarryTarget;
    if (!target) {
      return false;
    }

    if (target.mode === 'time') {
      if (!this.applyVisibleTimeRangeToChart(paneId, target.timeRange, true)) {
        return false;
      }
      const appliedTime =
        this.getPaneVisibleTimeRange(paneId) ?? target.timeRange;
      this.lastVisibleTimeRange = appliedTime;
      const logical =
        this.getPaneLogicalRange(paneId) ??
        buildLiveEdgeLogicalRange(
          candleCount,
          target.rightOffsetBars,
          target.visibleBarSpan,
        );
      if (logical) {
        this.lastCandleRange = logical;
      }
      return true;
    }

    if (!this.applyCandleRangeToChart(paneId, target.range, true)) {
      return false;
    }
    this.lastCandleRange = target.range;
    const timeRange = this.getPaneVisibleTimeRange(paneId);
    if (timeRange) {
      this.lastVisibleTimeRange = timeRange;
    }
    return true;
  }

  /** Stores app-owned candle logical range without propagating to panes. */
  setAuthoritativeCandleRange(candleRange: LogicalRange): void {
    if (!this.isValidLogicalRange(candleRange)) {
      return;
    }
    this.lastCandleRange = candleRange;
  }

  /** Stores app-owned visible time range without propagating to panes. */
  setAuthoritativeVisibleTimeRange(timeRange: VisibleTimeRange): void {
    if (!this.isValidVisibleTimeRange(timeRange)) {
      return;
    }
    this.lastVisibleTimeRange = timeRange;
  }

  /** Copies widest registered pane logical range to every other pane at load settle. */
  publishInitialSyncFromRegistry(
    paneIds: readonly string[],
    candleCount = 0,
  ): LogicalRange | null {
    if (paneIds.length === 0) {
      return null;
    }

    let sourceId: string | null = null;
    let sourceRange: LogicalRange | null = null;
    for (const paneId of paneIds) {
      const range = this.getPaneLogicalRange(paneId);
      if (!range) {
        continue;
      }
      if (!sourceRange || range.to > sourceRange.to) {
        sourceRange = range;
        sourceId = paneId;
      }
    }

    if (!sourceRange || !sourceId) {
      return null;
    }

    // Retained LWC instances can keep a stale logical `to` (rightOffset 0).
    // Snap to live edge with the current visible span when bar count is known.
    let snappedToLiveEdge = false;
    if (candleCount > 0) {
      const span = Math.max(1, sourceRange.to - sourceRange.from);
      const live = buildLiveEdgeLogicalRange(
        candleCount,
        CHART_RIGHT_OFFSET_BARS,
        span,
      );
      if (
        live &&
        (Math.abs(live.to - sourceRange.to) > 0.01 ||
          Math.abs(live.from - sourceRange.from) > 0.01)
      ) {
        sourceRange = live;
        snappedToLiveEdge = true;
      }
    }

    for (const paneId of paneIds) {
      if (paneId === sourceId && !snappedToLiveEdge) {
        continue;
      }
      this.applyCandleRangeToChart(paneId, sourceRange, true);
    }

    const sourceTimeRange = this.getPaneVisibleTimeRange(sourceId);

    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('sync_initial_publish', {
        sourcePaneId: sourceId,
        logicalRange: sourceRange,
        visibleTimeRange: sourceTimeRange,
        targetPaneIds: paneIds.filter((id) => id !== sourceId),
        candleCount,
      });
    }

    this.lastCandleRange = sourceRange;
    if (sourceTimeRange) {
      this.lastVisibleTimeRange = sourceTimeRange;
    }

    return sourceRange;
  }

  /** Returns the last propagated candle logical range from pan sync. */
  getLastCandleRange(): LogicalRange | null {
    return this.lastCandleRange;
  }

  /** Returns the last propagated visible UTC window from candle/indicator panes. */
  getLastVisibleTimeRange(): VisibleTimeRange | null {
    return this.lastVisibleTimeRange ?? this.getReferenceVisibleTimeRange();
  }

  /** Sets visible time range on one pane without propagating. */
  applyVisibleTimeRangeToChart(
    chartId: string,
    timeRange: VisibleTimeRange,
    force = false,
  ): boolean {
    if (!this.isValidVisibleTimeRange(timeRange)) {
      return false;
    }
    const timeScale = this.getChart(chartId)?.timeScale();
    if (!timeScale) {
      return false;
    }
    if (!force) {
      const current = this.getPaneVisibleTimeRange(chartId);
      if (current && visibleTimeRangesEqual(current, timeRange)) {
        return true;
      }
    }
    try {
      this.ignoreNextRangeChange.add(chartId);
      timeScale.setVisibleRange({
        from: timeRange.from as UTCTimestamp,
        to: timeRange.to as UTCTimestamp,
      });
      return true;
    } catch {
      this.ignoreNextRangeChange.delete(chartId);
      return false;
    }
  }

  /** Sets visible logical range on one pane without propagating. */
  applyCandleRangeToChart(
    chartId: string,
    candleRange: LogicalRange,
    force = false,
  ): boolean {
    if (!this.isValidLogicalRange(candleRange)) return false;
    const timeScale = this.getChart(chartId)?.timeScale();
    if (!timeScale) return false;
    if (!force) {
      const current = timeScale.getVisibleLogicalRange();
      if (current && this.rangesEqual(current, candleRange)) {
        return true;
      }
    }
    try {
      this.ignoreNextRangeChange.add(chartId);
      timeScale.setVisibleLogicalRange(candleRange);
      return true;
    } catch {
      this.ignoreNextRangeChange.delete(chartId);
      return false;
    }
  }

  /** Updates last candle range and propagates logical range to other candle panes. */
  publishCandleRangeFromPane(
    sourceChartId: string,
    candleRange: LogicalRange,
  ): void {
    if (!this.isValidLogicalRange(candleRange)) return;
    this.lastCandleRange = candleRange;
    this.applyCandleRangeToChart(sourceChartId, candleRange, true);
    this.propagateCandleLogicalRange(sourceChartId, candleRange);
    const timeRange = this.getPaneVisibleTimeRange(sourceChartId);
    if (timeRange) {
      this.lastVisibleTimeRange = timeRange;
    }
  }

  /**
   * Shifts tail-anchored logical range on every registered candle pane when bar
   * count grows at the series tail (live OHLC snapshots).
   */
  extendAllCandlePanesForAddedBars(
    prevBarCount: number,
    newBarCount: number,
  ): boolean {
    if (this.syncPaused || this.registry.size === 0) {
      return false;
    }

    const { range: rangeBefore } = this.resolveAuthoritativeCandleRange();
    const computedLogical = computeExtendedLogicalRangeForAddedBars(
      prevBarCount,
      newBarCount,
      rangeBefore,
    );
    if (!computedLogical.applied || !computedLogical.range) {
      return false;
    }

    const extendedLogical = computedLogical.range;
    for (const paneId of this.registry.keys()) {
      this.applyCandleRangeToChart(paneId, extendedLogical, true);
    }

    this.lastCandleRange = extendedLogical;
    const refTime = this.getReferenceVisibleTimeRange();
    if (refTime) {
      this.lastVisibleTimeRange = refTime;
    }

    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('sync_tail_extend_all', {
        prevBarCount,
        newBarCount,
        delta: computedLogical.delta,
        logicalRange: extendedLogical,
        paneIds: [...this.registry.keys()],
      });
    }

    return true;
  }

  /** Starts a live OHLC tick barrier; panes call notifyLiveDataApplied when data is applied. */
  beginLiveTick(
    tickId: number,
    prevCount: number,
    newCount: number,
    tailOpenTimeMs: number,
    prevTailOpenTimeMs: number,
    barIntervalSec: number,
  ): void {
    if (this.liveTickCommitRafId !== null) {
      cancelAnimationFrame(this.liveTickCommitRafId);
      this.liveTickCommitRafId = null;
    }
    if (this.liveTickVerifyRafId !== null) {
      cancelAnimationFrame(this.liveTickVerifyRafId);
      this.liveTickVerifyRafId = null;
    }
    const tailAdvanced =
      tailOpenTimeMs > 0 &&
      prevTailOpenTimeMs > 0 &&
      tailOpenTimeMs > prevTailOpenTimeMs;
    this.liveTickPending = {
      tickId,
      prevCount,
      newCount,
      tailOpenTimeMs,
      prevTailOpenTimeMs,
      barIntervalSec,
      startCandleRange: this.lastCandleRange
        ? { ...this.lastCandleRange }
        : null,
      startVisibleTimeRange: this.lastVisibleTimeRange
        ? { ...this.lastVisibleTimeRange }
        : null,
    };
    this.liveTickReadyPanes.clear();
    this.liveTickCommitAttempt = 0;
    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('live_tick_begin', {
        tickId,
        prevCount,
        newCount,
        tailOpenTimeMs,
        prevTailOpenTimeMs,
        barIntervalSec,
        paneCount: this.registry.size,
        barAdded: newCount > prevCount,
        tailAdvanced,
        startLogical: this.liveTickPending.startCandleRange,
        startTime: this.liveTickPending.startVisibleTimeRange,
      });
    }
  }

  /** Returns the active live tick id, or 0 when no tick is in progress. */
  getCurrentLiveTickId(): number {
    return this.liveTickPending?.tickId ?? 0;
  }

  /** Marks one pane as finished applying live series data for the current tick. */
  notifyLiveDataApplied(paneId: string, tickId: number): void {
    const pending = this.liveTickPending;
    if (!pending || pending.tickId !== tickId) {
      return;
    }
    if (!this.registry.has(paneId)) {
      return;
    }
    this.liveTickReadyPanes.add(paneId);
    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('live_tick_pane_ready', {
        tickId,
        paneId,
        readyCount: this.liveTickReadyPanes.size,
        paneCount: this.registry.size,
      });
    }
    this.tryCommitLiveTickViewport();
  }

  private tryCommitLiveTickViewport(): void {
    const pending = this.liveTickPending;
    if (!pending) {
      return;
    }
    if (this.syncPaused) {
      return;
    }

    const expected = this.getRegisteredPaneIds();
    if (expected.length === 0) {
      return;
    }

    const allReady = expected.every((id) => this.liveTickReadyPanes.has(id));
    if (allReady) {
      this.scheduleLiveTickCommit(pending);
      return;
    }

    this.liveTickCommitAttempt += 1;
    if (this.liveTickCommitAttempt < CHART_LOAD_SETTLE_MAX_ATTEMPTS) {
      if (chartLoadDiagnostics.isEnabled()) {
        chartLoadDiagnostics.log('live_tick_barrier_wait', {
          tickId: pending.tickId,
          attempt: this.liveTickCommitAttempt,
          readyCount: this.liveTickReadyPanes.size,
          paneCount: expected.length,
          missingPaneIds: expected.filter(
            (id) => !this.liveTickReadyPanes.has(id),
          ),
        });
      }
      this.scheduleLiveTickCommitAttempt();
      return;
    }

    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('live_tick_barrier_force_commit', {
        tickId: pending.tickId,
        attempt: this.liveTickCommitAttempt,
        readyCount: this.liveTickReadyPanes.size,
        paneCount: expected.length,
      });
    }
    this.scheduleLiveTickCommit(pending);
  }

  private scheduleLiveTickCommit(
    pending: NonNullable<typeof this.liveTickPending>,
  ): void {
    if (this.liveTickCommitRafId !== null) {
      cancelAnimationFrame(this.liveTickCommitRafId);
    }
    this.liveTickCommitRafId = requestAnimationFrame(() => {
      this.liveTickCommitRafId = null;
      this.commitLiveTickViewport(
        pending.prevCount,
        pending.newCount,
        pending.tickId,
        pending.barIntervalSec,
        pending.tailOpenTimeMs,
        pending.prevTailOpenTimeMs,
        pending.startCandleRange,
        pending.startVisibleTimeRange,
      );
      this.liveTickPending = null;
      this.liveTickReadyPanes.clear();
      this.liveTickCommitAttempt = 0;
    });
  }

  private scheduleLiveTickCommitAttempt(): void {
    if (this.liveTickCommitRafId !== null) {
      cancelAnimationFrame(this.liveTickCommitRafId);
    }
    this.liveTickCommitRafId = requestAnimationFrame(() => {
      this.liveTickCommitRafId = null;
      this.tryCommitLiveTickViewport();
    });
  }

  /** Applies one shared logical range to every registered pane after a live tick. */
  commitLiveTickViewport(
    prevBarCount: number,
    newBarCount: number,
    tickId: number,
    barIntervalSec: number,
    tailOpenTimeMs = 0,
    prevTailOpenTimeMs = 0,
    startCandleRange: LogicalRange | null = null,
    startVisibleTimeRange: VisibleTimeRange | null = null,
  ): boolean {
    if (this.syncPaused || this.registry.size === 0) {
      return false;
    }

    const tailAdvanced =
      tailOpenTimeMs > 0 &&
      prevTailOpenTimeMs > 0 &&
      tailOpenTimeMs > prevTailOpenTimeMs;
    const barAdded = newBarCount > prevBarCount;
    const barRemoved = newBarCount < prevBarCount;

    const { range: rangeBefore } = this.resolveAuthoritativeCandleRange();
    if (!rangeBefore && !startVisibleTimeRange && !this.lastVisibleTimeRange) {
      return false;
    }

    const rangeBase = startCandleRange ?? rangeBefore;
    const timeRangeBefore =
      startVisibleTimeRange ??
      this.lastVisibleTimeRange ??
      this.getReferenceVisibleTimeRange();

    let rangeAfter = rangeBefore ?? rangeBase;
    let extended = false;

    const viewportAtLiveTail =
      rangeBase !== null &&
      this.isValidLogicalRange(rangeBase) &&
      rangeBase.to >= prevBarCount - 1 - VIEWPORT_LIVE_EDGE_TOLERANCE;

    const wantsTailFollow = (tailAdvanced || barAdded) && viewportAtLiveTail;

    if (barAdded && wantsTailFollow && rangeBase) {
      const computedLogical = computeExtendedLogicalRangeForAddedBars(
        prevBarCount,
        newBarCount,
        rangeBase,
      );
      if (computedLogical.applied && computedLogical.range) {
        rangeAfter = computedLogical.range;
        extended = true;
      }
    }

    const holdViewportAtTickStart =
      wantsTailFollow &&
      !barAdded &&
      !barRemoved &&
      rangeBase !== null &&
      this.isValidLogicalRange(rangeBase);

    if (
      barRemoved &&
      rangeBase &&
      this.isValidLogicalRange(rangeBase) &&
      prevBarCount > newBarCount
    ) {
      const drop = prevBarCount - newBarCount;
      rangeAfter = {
        from: rangeBase.from - drop,
        to: rangeBase.to - drop,
      };
    }

    const logicalRangeToApply =
      barAdded &&
      wantsTailFollow &&
      rangeAfter &&
      this.isValidLogicalRange(rangeAfter)
        ? rangeAfter
        : barRemoved && rangeAfter && this.isValidLogicalRange(rangeAfter)
          ? rangeAfter
          : holdViewportAtTickStart
            ? rangeBase
            : null;

    const paneSnapshots: {
      paneId: string;
      logicalRangeBefore: LogicalRange | null;
      logicalRangeAfter: LogicalRange | null;
      visibleTimeBefore: VisibleTimeRange | null;
      visibleTimeAfter: VisibleTimeRange | null;
      logicalReadback: LogicalRange | null;
      visibleTimeReadback: VisibleTimeRange | null;
    }[] = [];

    this.runWithoutRangePropagation(() => {
      if (logicalRangeToApply) {
        this.applyLogicalRangeToAllPanes(logicalRangeToApply, paneSnapshots);
        this.lastCandleRange = logicalRangeToApply;
        rangeAfter = logicalRangeToApply;
      } else if (rangeAfter) {
        this.lastCandleRange = rangeAfter;
      }
      const refTime = this.getReferenceVisibleTimeRange();
      if (refTime) {
        this.lastVisibleTimeRange = refTime;
      } else if (timeRangeBefore) {
        this.lastVisibleTimeRange = timeRangeBefore;
      }
    });

    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('live_tick_viewport_commit', {
        tickId,
        prevCount: prevBarCount,
        newCount: newBarCount,
        tailAdvanced,
        barAdded,
        barRemoved,
        holdViewportAtTickStart,
        extended,
        logicalRangeToApply,
        viewportAtLiveTail,
        wantsTailFollow,
        rangeBase,
        rangeBefore,
        rangeAfter,
        timeRangeBefore,
        barIntervalSec,
        tailOpenTimeMs,
        prevTailOpenTimeMs,
        panes: paneSnapshots,
      });
    }

    this.scheduleLiveTickVerify(tickId, logicalRangeToApply);
    return true;
  }

  /** Sets the same logical range on every registered pane. */
  private applyLogicalRangeToAllPanes(
    candleRange: LogicalRange,
    paneSnapshots: {
      paneId: string;
      logicalRangeBefore: LogicalRange | null;
      logicalRangeAfter: LogicalRange | null;
      visibleTimeBefore: VisibleTimeRange | null;
      visibleTimeAfter: VisibleTimeRange | null;
      logicalReadback: LogicalRange | null;
      visibleTimeReadback: VisibleTimeRange | null;
    }[] = [],
  ): void {
    for (const paneId of this.registry.keys()) {
      const logicalRangeBefore = this.getPaneLogicalRange(paneId);
      const visibleTimeBefore = this.getPaneVisibleTimeRange(paneId);
      this.applyCandleRangeToChart(paneId, candleRange, true);
      paneSnapshots.push({
        paneId,
        logicalRangeBefore,
        logicalRangeAfter: candleRange,
        visibleTimeBefore,
        visibleTimeAfter: this.getPaneVisibleTimeRange(paneId),
        logicalReadback: this.getPaneLogicalRange(paneId),
        visibleTimeReadback: this.getPaneVisibleTimeRange(paneId),
      });
    }
  }

  /** One rAF after commit; re-applies authoritative range then checks alignment. */
  private scheduleLiveTickVerify(
    tickId: number,
    expectedRange: LogicalRange | null = null,
  ): void {
    if (this.liveTickVerifyRafId !== null) {
      cancelAnimationFrame(this.liveTickVerifyRafId);
    }
    this.liveTickVerifyRafId = requestAnimationFrame(() => {
      this.liveTickVerifyRafId = null;
      if (expectedRange && this.isValidLogicalRange(expectedRange)) {
        this.runWithoutRangePropagation(() => {
          this.applyLogicalRangeToAllPanes(expectedRange);
          this.lastCandleRange = expectedRange;
        });
      }
      this.checkLiveTickAlignment('live_tick_post_commit', tickId);
    });
  }

  /** Runs fn while suppressing visible-range propagation (indicator setData). */
  runWithoutRangePropagation(fn: () => void): void {
    this.rangePropagationSuppressDepth += 1;
    try {
      fn();
    } finally {
      this.rangePropagationSuppressDepth -= 1;
    }
  }

  /** Logs when registered candle panes disagree on visible logical range. */
  logSyncInvariantViolation(context: string): void {
    if (!chartLoadDiagnostics.isEnabled()) {
      return;
    }
    const paneIds = this.getRegisteredPaneIds();
    if (paneIds.length === 0) {
      return;
    }

    const ranges: Record<string, LogicalRange | null> = {};
    let baseline: LogicalRange | null = null;
    for (const paneId of paneIds) {
      const range = this.getPaneLogicalRange(paneId);
      ranges[paneId] = range;
      if (range && baseline === null) {
        baseline = range;
      }
    }

    if (baseline === null) {
      return;
    }

    for (const paneId of paneIds) {
      const range = ranges[paneId];
      if (range && !this.rangesEqual(range, baseline)) {
        chartLoadDiagnostics.log('sync_invariant_violation', {
          context,
          baseline,
          ranges,
        });
        return;
      }
    }
  }

  /** Snapshots every registered pane and logs alignment after a live tick. */
  logLiveTickSyncCheck(context: string): void {
    this.checkLiveTickAlignment(context);
  }

  /** Compares registered pane logical ranges against lastCandleRange. */
  checkLiveTickAlignment(context: string, tickId: number | null = null): void {
    const paneIds = this.getRegisteredPaneIds();
    if (paneIds.length === 0) {
      return;
    }

    const panes: ChartViewportSnapshot[] = [];
    for (const paneId of paneIds) {
      const entry = this.registry.get(paneId);
      const chart = entry?.getChart() ?? null;
      panes.push(
        snapshotChartViewport(paneId, chart, entry?.getBarCount() ?? 0, null),
      );
    }

    let misaligned = false;
    let maxToDelta = 0;
    const paneDrift: {
      paneId: string;
      logicalDelta: number | null;
      timeDeltaSec: number | null;
    }[] = [];

    let baselineLogical: LogicalRange | null = this.lastCandleRange;
    const paneLogicalRanges = panes
      .map((pane) => pane.logicalRange)
      .filter((range): range is LogicalRange => range !== null);
    if (paneLogicalRanges.length > 0) {
      const consensus = paneLogicalRanges[0];
      const panesAgree = paneLogicalRanges.every((range) =>
        this.rangesEqual(range, consensus),
      );
      if (
        panesAgree &&
        (!baselineLogical || !this.rangesEqual(baselineLogical, consensus))
      ) {
        baselineLogical = consensus;
      }
    }
    if (!baselineLogical) {
      for (const pane of panes) {
        if (pane.logicalRange) {
          baselineLogical = pane.logicalRange;
          break;
        }
      }
    }

    if (baselineLogical) {
      for (const pane of panes) {
        if (
          !pane.logicalRange ||
          !this.rangesEqual(pane.logicalRange, baselineLogical)
        ) {
          misaligned = true;
          const logicalDelta = pane.logicalRange
            ? pane.logicalRange.to - baselineLogical.to
            : null;
          maxToDelta = Math.max(
            maxToDelta,
            logicalDelta !== null ? Math.abs(logicalDelta) : 0,
          );
          paneDrift.push({
            paneId: pane.paneId,
            logicalDelta,
            timeDeltaSec: null,
          });
        }
      }
    }

    const baselineTime = this.lastVisibleTimeRange;

    const summary = {
      context,
      tickId,
      misaligned,
      maxToDelta,
      paneCount: panes.length,
      expectedLogical: baselineLogical,
      expectedTime: baselineTime,
      paneDrift,
      panes: misaligned ? panes : [],
    };

    if (misaligned && context === 'live_tick_post_commit') {
      console.warn(
        `[ChartSync:DESYNC] tickId=${tickId ?? '?'} maxLogicalDelta=${maxToDelta} panes=${panes.length}`,
      );
      console.warn(
        `  expected logical=${formatLogicalRangeForLog(baselineLogical)}`,
      );
      for (const pane of panes) {
        console.warn(
          `  ${pane.paneId} logical=${formatLogicalRangeForLog(pane.logicalRange)} bars=${pane.candleCount}`,
        );
      }
    }

    if (!chartLoadDiagnostics.isEnabled()) {
      return;
    }

    if (misaligned) {
      chartLoadDiagnostics.log('live_tick_sync_check', summary);
      return;
    }

    chartLoadDiagnostics.log('live_tick_sync_ok', {
      context,
      tickId,
      paneCount: panes.length,
      expectedLogical: baselineLogical,
      expectedTime: baselineTime,
    });
  }

  /** Registers pane accessors used for time-scale sync and settle. */
  register(
    chartId: string,
    getChart: () => IChartApi | null,
    getBarCount: () => number,
    getSeriesLength?: () => number | null,
    getMainSeries?: () => PriceScaleSeries | null,
    getChartContainer?: () => HTMLElement | null,
  ): void {
    this.registry.set(chartId, {
      getChart,
      getBarCount,
      getSeriesLength,
      getMainSeries,
      getChartContainer,
    });
  }

  /** Removes a pane from the registry and clears pending range ignores. */
  unregister(chartId: string): void {
    this.registry.delete(chartId);
    this.ignoreNextRangeChange.delete(chartId);
    if (this.applyingSyncFromId === chartId) {
      this.clearApplyingSync();
    }
  }

  /** Returns the reference candle logical range across registered panes. */
  getVisibleLogicalRange(): LogicalRange | null {
    return this.getReferenceCandleLogicalRange();
  }

  /** Returns the visible logical range for one registered candle pane sync id. */
  getLogicalRangeForSyncId(syncId: string): LogicalRange | null {
    return this.getPaneLogicalRange(syncId);
  }

  /** Picks the widest valid candle logical range from registered candle panes. */
  getReferenceCandleLogicalRange(): LogicalRange | null {
    let best: LogicalRange | null = null;
    for (const paneId of this.registry.keys()) {
      const range = this.getPaneLogicalRange(paneId);
      if (!range) continue;
      if (!best || range.to > best.to) {
        best = range;
      }
    }
    return best;
  }

  /** Propagates a pane logical range change to all other registered panes. */
  onVisibleLogicalRangeChange(
    chartId: string,
    range: LogicalRange | null,
  ): void {
    if (range === null) return;
    if (this.ignoreNextRangeChange.delete(chartId)) return;
    if (this.syncPaused) {
      return;
    }
    if (this.rangePropagationSuppressDepth > 0) {
      return;
    }
    if (!this.isValidLogicalRange(range)) return;
    if (
      this.applyingSyncFromId !== null &&
      this.applyingSyncFromId !== chartId
    ) {
      this.pendingRangeChange = { chartId, range };
      return;
    }

    this.applyingSyncFromId = chartId;
    this.lastCandleRange = range;
    this.propagateCandleLogicalRange(chartId, range);
    const timeRange = this.getPaneVisibleTimeRange(chartId);
    if (timeRange) {
      this.lastVisibleTimeRange = timeRange;
    }
    this.scheduleApplyingSyncClear();
  }

  private propagateCandleLogicalRange(
    sourceChartId: string,
    candleRange: LogicalRange,
  ): void {
    for (const [id] of this.registry) {
      if (id === sourceChartId) continue;
      this.applyCandleRangeToChart(id, candleRange);
    }
  }

  private scheduleApplyingSyncClear(): void {
    if (this.applyingClearTimer !== null) {
      clearTimeout(this.applyingClearTimer);
    }
    this.applyingClearTimer = setTimeout(() => {
      this.applyingSyncFromId = null;
      this.applyingClearTimer = null;
      const pending = this.pendingRangeChange;
      this.pendingRangeChange = null;
      if (pending) {
        this.onVisibleLogicalRangeChange(pending.chartId, pending.range);
      }
    }, 0);
  }

  private clearApplyingSync(): void {
    if (this.applyingClearTimer !== null) {
      clearTimeout(this.applyingClearTimer);
      this.applyingClearTimer = null;
    }
    this.applyingSyncFromId = null;
  }

  /** App-owned range for live commits; falls back to widest registered pane when unset. */
  private resolveAuthoritativeCandleRange(): {
    range: LogicalRange | null;
    source: 'lastCandleRange' | 'pane_fallback';
  } {
    if (this.lastCandleRange !== null) {
      return { range: this.lastCandleRange, source: 'lastCandleRange' };
    }
    const fallback = this.getReferenceCandleLogicalRange();
    if (fallback === null) {
      return { range: null, source: 'pane_fallback' };
    }
    return { range: fallback, source: 'pane_fallback' };
  }

  /** Returns the widest valid visible time range from registered candle panes. */
  private getReferenceVisibleTimeRange(): VisibleTimeRange | null {
    let best: VisibleTimeRange | null = null;
    for (const paneId of this.registry.keys()) {
      const range = this.getPaneVisibleTimeRange(paneId);
      if (!range) {
        continue;
      }
      if (!best || range.to > best.to) {
        best = range;
      }
    }
    return best;
  }

  private getPaneVisibleTimeRange(chartId: string): VisibleTimeRange | null {
    const timeScale = this.registry.get(chartId)?.getChart()?.timeScale();
    if (!timeScale) {
      return null;
    }
    try {
      const range = timeScale.getVisibleRange();
      if (
        !range ||
        typeof range.from !== 'number' ||
        typeof range.to !== 'number'
      ) {
        return null;
      }
      const visible = { from: range.from, to: range.to };
      return this.isValidVisibleTimeRange(visible) ? visible : null;
    } catch {
      return null;
    }
  }

  private isValidVisibleTimeRange(range: VisibleTimeRange): boolean {
    return (
      Number.isFinite(range.from) &&
      Number.isFinite(range.to) &&
      range.to > range.from
    );
  }

  private getPaneLogicalRange(chartId: string): LogicalRange | null {
    const range =
      this.registry
        .get(chartId)
        ?.getChart()
        ?.timeScale()
        ?.getVisibleLogicalRange() ?? null;
    if (!range || !this.isValidLogicalRange(range)) {
      return null;
    }
    return range;
  }

  private getMaxRegisteredBarCount(): number {
    let max = 0;
    for (const entry of this.registry.values()) {
      const count = entry.getBarCount();
      if (count > max) {
        max = count;
      }
    }
    return max;
  }

  private isValidLogicalRange(range: LogicalRange): boolean {
    return (
      Number.isFinite(range.from) &&
      Number.isFinite(range.to) &&
      range.to > range.from
    );
  }

  private rangesEqual(a: LogicalRange, b: LogicalRange): boolean {
    return a.from === b.from && a.to === b.to;
  }
}
