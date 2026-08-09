// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DestroyRef, Injectable, inject } from '@angular/core';
import type { IChartApi } from 'lightweight-charts';
import {
  CHART_RESIZE_DEBOUNCE_MS,
  DEFAULT_CHART_INTERVAL,
} from '../../constants/chart.constants';
import type { OhlcCandle } from '../load/chart.service';
import { isOtTimingEnabled, otTimingSpan } from '../../logging';
import { chartSyncId } from '../sync/chart-sync-id.util';
import { paneReadyBlockedReason } from '../load/chart-load-pane-ready.util';
import { ohlcCandlesFingerprint } from '../price/price-candle-series.cache';
import {
  ChartScaleActionsService,
  createChartScaleAdapter,
  type ChartScaleAdapter,
} from '../scale/chart-scale-actions.service';
import { ChartPriceScalePersistenceService } from '../scale/chart-price-scale-persistence.service';
import { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import { ChartLoadCoordinatorService } from '../load/chart-load-coordinator.service';
import { ChartIntervalService } from '../load/chart-interval.service';
import { chartLoadDiagnostics } from '../load/chart-load-diagnostics';
import { ChartCoreService } from '../load/chart-core.service';
import { ChartThemeService } from '../load/chart-theme.service';
import type { IndicatorChartInputsBase } from './indicator-chart-inputs';
import { resolveIndicatorApplyPath } from './indicator-pane-apply-path';
import {
  deferIndicatorPolicyYUntilSettle,
  resolveIndicatorIntervalSticky,
} from './indicator-autofit-policy';
import {
  INDICATOR_PANE_RECIPE,
  type IndicatorPaneRecipe,
} from './indicator-pane-recipe';

/** Owns one LWC indicator pane: lifecycle, setData, scale, and sync registration. */
@Injectable()
export class IndicatorPaneController<TRefs = unknown, TPoint = unknown> {
  private readonly recipe = inject(
    INDICATOR_PANE_RECIPE,
  ) as IndicatorPaneRecipe<TRefs, TPoint>;
  private readonly chartScaleActions = inject(ChartScaleActionsService);
  private readonly priceScalePersistence = inject(
    ChartPriceScalePersistenceService,
  );
  private readonly timeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly loadCoordinator = inject(ChartLoadCoordinatorService);
  private readonly chartInterval = inject(ChartIntervalService);
  private readonly chartCore = inject(ChartCoreService);
  private readonly chartTheme = inject(ChartThemeService);
  private readonly destroyRef = inject(DestroyRef);

  private chart: IChartApi | null = null;
  private refs: TRefs | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private priceScaleSaveInterval: ReturnType<typeof setInterval> | null = null;
  private timeScaleSyncUnsubscribe: (() => void) | null = null;
  private candleCount = 0;
  private lastData: TPoint[] = [];
  private lastCandles: OhlcCandle[] = [];
  private lastFingerprint = '';
  private autoFitApplied = false;
  private lastAutoFitOnInit = false;
  private firstFullExtrasApplied = false;
  private symbol: string | null = null;
  private exchangeId: number | null = null;
  private sectionId: string | null = null;
  private showTimeAxis = true;
  private interval = DEFAULT_CHART_INTERVAL;
  private readonly pendingInitialYScale = new Map<
    string,
    { adapter: ChartScaleAdapter; markApplied: () => void }
  >();

  /** Constructs the instance. */
  constructor() {
    const unregisterTheme = this.chartTheme.registerRefresher(() =>
      this.applyThemeOptions(),
    );
    const unregisterPolicyY = this.loadCoordinator.registerPolicyYRefresh(() =>
      this.refreshPolicyYAfterSettle(),
    );
    this.destroyRef.onDestroy(() => {
      unregisterTheme();
      unregisterPolicyY();
    });
  }

  /** Updates . */
  update(
    container: HTMLElement | null,
    inputs: IndicatorChartInputsBase,
  ): void {
    this.symbol = inputs.symbol;
    this.exchangeId = inputs.exchangeId;
    this.sectionId = inputs.sectionId;
    this.showTimeAxis = inputs.showTimeAxis;
    this.lastAutoFitOnInit = inputs.autoFitOnInit;
    const sticky = resolveIndicatorIntervalSticky(
      this.interval,
      inputs.interval ?? this.chartInterval.apiInterval(),
      DEFAULT_CHART_INTERVAL,
    );
    if (sticky.clearSticky) {
      this.autoFitApplied = false;
      this.pendingInitialYScale.clear();
    }
    this.interval = sticky.interval;
    if (inputs.loading) {
      return;
    }
    if (inputs.candles.length === 0) return;
    if (!container) return;
    this.candleCount = inputs.candles.length;
    const loadActive =
      inputs.sectionId != null && this.loadCoordinator.isInitialLoadActive();
    const deferPolicyY =
      inputs.autoFitOnInit && deferIndicatorPolicyYUntilSettle(loadActive);
    const t0 = performance.now();
    this.ensureChart(container);
    const ensureMs = performance.now() - t0;
    const tApply = performance.now();
    this.timeScaleSync.runWithoutRangePropagation(() => {
      this.applyData(inputs, { deferPolicyY });
      if (loadActive && inputs.sectionId) {
        this.timeScaleSync.applyPendingViewportCarryToPane(
          chartSyncId(inputs.sectionId, this.recipe.pane),
          inputs.candles.length,
        );
      }
    });
    // When deferPolicyY, settle registerPolicyYRefresh applies the only fit.
    const applyMs = performance.now() - tApply;
    if (isOtTimingEnabled()) {
      otTimingSpan(`pane:${this.recipe.pane}:ensureChart`, ensureMs, {
        section: `pane_${this.recipe.pane}`,
        candles: inputs.candles.length,
      });
      otTimingSpan(`pane:${this.recipe.pane}:setData`, applyMs, {
        section: `pane_${this.recipe.pane}`,
        candles: inputs.candles.length,
      });
    }
    this.notifyLoadPaneReady(inputs.sectionId, container);
    this.notifyLiveDataAppliedIfNeeded(inputs.sectionId);
  }

  /** Destroys . */
  destroy(sectionId: string | null): void {
    this.autoFitApplied = false;
    this.firstFullExtrasApplied = false;
    if (this.priceScaleSaveInterval) {
      clearInterval(this.priceScaleSaveInterval);
      this.priceScaleSaveInterval = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    if (this.timeScaleSyncUnsubscribe) {
      this.timeScaleSyncUnsubscribe();
      this.timeScaleSyncUnsubscribe = null;
    }
    if (sectionId) {
      this.timeScaleSync.unregister(chartSyncId(sectionId, this.recipe.pane));
    }
    if (this.chart) {
      this.chart.remove();
      this.chart = null;
      this.refs = null;
    }
    this.lastData = [];
    this.lastCandles = [];
    this.lastFingerprint = '';
  }

  /** Returns chart scale adapter. */
  getChartScaleAdapter(): ChartScaleAdapter {
    return createChartScaleAdapter({
      getChart: () => this.chart,
      getMainSeries: () =>
        this.refs ? this.recipe.getMainSeries(this.refs) : null,
      getChartKey: () => this.recipe.chartKey,
      getSymbol: () => this.symbol ?? '',
      getExchangeId: () => this.exchangeId ?? 0,
      getInterval: () => this.interval || undefined,
      getFullDataMinMax: () =>
        this.recipe.getFullMinMax(this.lastData, this.lastCandles),
      getDataMinMaxInTimeRange: (fromSec, toSec) =>
        this.recipe.getMinMaxInRange(
          this.lastData,
          this.lastCandles,
          fromSec,
          toSec,
        ),
    });
  }

  /** Re-fits policy Y after settle finalizes the shared visible window. */
  private refreshPolicyYAfterSettle(): void {
    if (!this.lastAutoFitOnInit) {
      return;
    }
    if (!this.recipe.hasScaleData(this.lastData, this.lastCandles)) {
      return;
    }
    if (this.chartScaleActions.applyAutoIfReady(this.getChartScaleAdapter())) {
      this.autoFitApplied = true;
    }
  }

  /** On auto fit price scale. */
  onAutoFitPriceScale(): void {
    const adapter = this.getChartScaleAdapter();
    if (
      !adapter.getChart() ||
      !adapter.getMainSeries() ||
      !this.recipe.hasScaleData(this.lastData, this.lastCandles)
    ) {
      return;
    }
    this.chartScaleActions.applyAuto(adapter);
    this.autoFitApplied = true;
  }

  /** On reset price scale. */
  onResetPriceScale(): void {
    const adapter = this.getChartScaleAdapter();
    if (
      !adapter.getMainSeries() ||
      !this.symbol ||
      !this.recipe.hasScaleData(this.lastData, this.lastCandles)
    ) {
      return;
    }
    this.chartScaleActions.applyReset(adapter);
  }

  /** Applies theme options. */
  applyThemeOptions(): void {
    if (this.chart) {
      this.chartTheme.applyToChart(this.chart);
    }
  }

  private ensureChart(container: HTMLElement): void {
    if (this.chart) return;
    const min = this.recipe.minContainerSize;
    const width =
      min != null
        ? Math.max(container.clientWidth ?? 0, min)
        : container.clientWidth;
    const height =
      min != null
        ? Math.max(container.clientHeight ?? 0, min)
        : container.clientHeight;
    this.chart = this.chartCore.createChart(container, {
      width,
      height,
      showTimeAxis: this.showTimeAxis,
    });
    if (!this.chart) return;
    this.refs = this.recipe.createSeries(this.chart, this.interval);
    this.recipe.afterCreateSeries?.(this.refs);
    this.resizeObserver = new ResizeObserver(() => this.resize(container));
    this.resizeObserver.observe(container);
    requestAnimationFrame(() => this.resize(container));
    this.startPriceScaleSaveInterval();
    const sid = this.sectionId;
    if (sid) {
      const getSeriesLength = this.recipe.getSeriesLength;
      if (getSeriesLength) {
        this.timeScaleSync.register(
          chartSyncId(sid, this.recipe.pane),
          () => this.chart,
          () => this.candleCount,
          () => (this.refs ? getSeriesLength(this.refs) : null),
          () => (this.refs ? this.recipe.getMainSeries(this.refs) : null),
        );
      } else {
        this.timeScaleSync.register(
          chartSyncId(sid, this.recipe.pane),
          () => this.chart,
          () => this.candleCount,
        );
      }
      this.timeScaleSyncUnsubscribe =
        this.chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
          const id = this.sectionId;
          if (!id) return;
          const range =
            this.chart?.timeScale().getVisibleLogicalRange() ?? null;
          this.timeScaleSync.onVisibleLogicalRangeChange(
            chartSyncId(id, this.recipe.pane),
            range,
          );
        }) ?? null;
    }
  }

  private applyData(
    inputs: IndicatorChartInputsBase,
    opts: { deferPolicyY: boolean },
  ): void {
    const candles = inputs.candles;
    if (candles.length === 0 || !this.refs) return;
    const interval = inputs.interval ?? this.interval;
    const path = resolveIndicatorApplyPath({
      candles,
      lastCandles: this.lastCandles,
      lastFingerprint: this.lastFingerprint,
      skipIdenticalFingerprint: this.recipe.skipIdenticalFingerprint === true,
      supportsIncremental: this.recipe.tryIncremental != null,
    });
    if (path === 'skipped') {
      this.logLivePaneApply(inputs.sectionId, 'skipped', {
        skipReason: 'fingerprint',
      });
      return;
    }
    if (path === 'incremental' && this.recipe.tryIncremental) {
      const prevBarCount = this.lastCandles.length;
      const next = this.recipe.tryIncremental(
        this.refs,
        candles,
        this.lastCandles,
        this.lastData,
        interval,
      );
      if (next != null) {
        this.lastData = next;
        this.logLivePaneApply(inputs.sectionId, 'incremental', {
          prevBarCount,
          newBarCount: candles.length,
        });
        this.lastCandles = candles.slice();
        if (this.recipe.skipIdenticalFingerprint) {
          this.lastFingerprint = ohlcCandlesFingerprint(candles);
        }
        return;
      }
    }

    const prevBarCount = this.lastCandles.length;
    this.lastData = this.recipe.setFullData(this.refs, candles, interval);
    if (!this.firstFullExtrasApplied) {
      this.recipe.afterFirstFullApply?.(this.refs);
      this.firstFullExtrasApplied = true;
    }
    this.lastCandles = candles.slice();
    if (this.recipe.skipIdenticalFingerprint) {
      this.lastFingerprint = ohlcCandlesFingerprint(candles);
    }
    if (!opts.deferPolicyY) {
      this.commitPolicyYFromLastData(inputs);
    }
    this.logLivePaneApply(inputs.sectionId, 'full', {
      prevBarCount,
      newBarCount: candles.length,
    });
  }

  private commitPolicyYFromLastData(inputs: IndicatorChartInputsBase): void {
    const { min: dataMin, max: dataMax } = this.recipe.getFullMinMax(
      this.lastData,
      this.lastCandles,
    );
    this.commitPaneYScaleOnLoad(
      inputs.sectionId ? chartSyncId(inputs.sectionId, this.recipe.pane) : null,
      this.getChartScaleAdapter(),
      inputs,
      dataMin,
      dataMax,
    );
  }

  private commitPaneYScaleOnLoad(
    paneId: string | null,
    adapter: ChartScaleAdapter,
    inputs: IndicatorChartInputsBase,
    dataMin: number,
    dataMax: number,
  ): void {
    if (inputs.autoFitOnInit) {
      if (this.autoFitApplied) {
        return;
      }
      const result = this.chartScaleActions.applyInitialYScale(adapter, {
        autoFitOnInit: true,
        dataMin,
        dataMax,
      });
      if (result.usedAuto) {
        this.autoFitApplied = true;
        if (paneId) {
          this.pendingInitialYScale.delete(paneId);
        }
      } else if (paneId) {
        this.pendingInitialYScale.set(paneId, {
          adapter,
          markApplied: () => {
            this.autoFitApplied = true;
          },
        });
      }
      return;
    }
    this.chartScaleActions.applyInitialYScale(adapter, {
      autoFitOnInit: false,
      dataMin,
      dataMax,
    });
  }

  private retryPendingInitialYScale(paneId: string): void {
    const pending = this.pendingInitialYScale.get(paneId);
    if (!pending) {
      return;
    }
    if (this.chartScaleActions.applyAutoIfReady(pending.adapter)) {
      pending.markApplied();
      this.pendingInitialYScale.delete(paneId);
    }
  }

  private notifyLoadPaneReady(
    sectionId: string | null,
    container: HTMLElement | null,
  ): void {
    if (!sectionId || !this.loadCoordinator.isInitialLoadActive()) {
      return;
    }
    const paneId = chartSyncId(sectionId, this.recipe.pane);
    const blockReason = paneReadyBlockedReason(container, this.chart);
    if (blockReason != null) {
      if (chartLoadDiagnostics.isEnabled()) {
        const logicalTo =
          this.chart?.timeScale()?.getVisibleLogicalRange()?.to ?? null;
        chartLoadDiagnostics.log('pane_ready_blocked', {
          paneId,
          reason: blockReason,
          containerWidth: container?.clientWidth ?? 0,
          containerHeight: container?.clientHeight ?? 0,
          logicalTo,
        });
      }
      return;
    }
    this.loadCoordinator.notifyPaneReady(paneId);
    this.retryPendingInitialYScale(paneId);
  }

  private notifyLiveDataAppliedIfNeeded(sectionId: string | null): void {
    if (!sectionId || this.loadCoordinator.isInitialLoadActive()) {
      return;
    }
    const tickId = this.timeScaleSync.getCurrentLiveTickId();
    if (tickId === 0) {
      return;
    }
    this.timeScaleSync.notifyLiveDataApplied(
      chartSyncId(sectionId, this.recipe.pane),
      tickId,
    );
  }

  private logLivePaneApply(
    sectionId: string | null,
    path: 'incremental' | 'full' | 'skipped',
    extra?: Record<string, unknown>,
  ): void {
    if (!sectionId || !chartLoadDiagnostics.isEnabled()) {
      return;
    }
    chartLoadDiagnostics.logPaneApply(
      chartSyncId(sectionId, this.recipe.pane),
      path,
      extra,
    );
  }

  private startPriceScaleSaveInterval(): void {
    this.priceScaleSaveInterval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const series = this.refs ? this.recipe.getMainSeries(this.refs) : null;
      if (!series) return;
      const symbol = this.symbol;
      if (!symbol) return;
      const range = series.priceScale().getVisibleRange();
      if (range) {
        this.priceScalePersistence.saveRange(
          this.recipe.chartKey,
          { from: range.from, to: range.to },
          symbol,
          this.exchangeId ?? 0,
          this.interval || undefined,
        );
      }
    }, CHART_RESIZE_DEBOUNCE_MS);
  }

  private resize(container: HTMLElement): void {
    if (this.chart) {
      this.chart.applyOptions({
        width: container.clientWidth,
        height: container.clientHeight,
      });
    }
  }
}
