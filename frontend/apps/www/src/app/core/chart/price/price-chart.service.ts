// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi, ISeriesApi } from 'lightweight-charts';
import { Injectable, inject, signal, DestroyRef } from '@angular/core';
import { CHART_RESIZE_DEBOUNCE_MS } from '../../constants/chart.constants';
import { type OhlcCandle } from '../load/chart.service';
import type { ChartScaleAdapter } from '../scale/chart-scale-actions.service';
import { ChartScaleActionsService } from '../scale/chart-scale-actions.service';
import { ChartPriceScalePersistenceService } from '../scale/chart-price-scale-persistence.service';
import { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import { ChartLoadCoordinatorService } from '../load/chart-load-coordinator.service';
import { chartLoadDiagnostics } from '../load/chart-load-diagnostics';
import { LocalStorageService } from '../../shell/local-storage.service';
import { type PriceRecipeRefs, type PriceMaRecipeRefs } from '../recipes';
import type { LogicalRange } from '../sync/chart-logical-range.util';
import { clearHeikinAshiSeriesCache } from './heikin-ashi-series.cache';
import { ChartCoreService } from '../load/chart-core.service';
import { ChartThemeService } from '../load/chart-theme.service';
import { priceChartSyncId } from '../sync/chart-sync-id.util';
import type {
  PatternTrendlineOverlay,
  PriceOverlay,
} from '../../pattern/pattern-recognition.service';
import type { FamilyPrimitive } from '../../pattern/pattern-family.util';
import type { PlanEntryZone } from '../../pattern/trading-plan-price.util';
import {
  DEFAULT_PRICE_CANDLE_MODE,
  PriceCandleMode,
} from '../../types/center-chart.types';
import type {
  PatternTrendlinePaintOptions,
  PriceChartInputs,
} from './price-chart.types';
import { PricePatternPaint } from './price-pattern-paint';
import { PriceYLock } from './price-y-lock';
import { applyPriceSeriesIfNeeded } from './price-series-apply';
import {
  applyPriceLineColor,
  clearBidAskLines,
  updateBidAskLines,
  type BidAskLineState,
} from './price-bid-ask';
import {
  commitPriceYScaleOnLoad,
  computeDataMinMaxFromCandles,
  computeDataMinMaxInTimeRange,
  computeSeriesMinMax,
  retryPendingInitialYScale,
  seriesBindClearsStickyAutoFit,
  setPriceVisibleRange,
  type PendingInitialYScale,
} from './price-y-scale';
import {
  ensurePriceChart,
  registerPriceSyncIfNeeded as registerPriceSyncOnHost,
  unregisterPriceSync as unregisterPriceSyncOnHost,
} from './price-lifecycle';
import {
  installPriceChartProbes,
  logPriceViewportInteraction,
  panPriceVisibleLogicalRange,
  sealPriceCandlePaint,
  zoomPriceVisibleLogicalRange,
} from './price-probes';

export type { PriceChartInputs, PatternTrendlinePaintOptions };

/** PriceChartService — public API. */
@Injectable()
export class PriceChartService {
  private readonly chartScaleActions = inject(ChartScaleActionsService);
  private readonly priceScalePersistence = inject(
    ChartPriceScalePersistenceService,
  );
  private readonly timeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly loadCoordinator = inject(ChartLoadCoordinatorService);
  private readonly localStorage = inject(LocalStorageService);
  private readonly chartCore = inject(ChartCoreService);
  private readonly chartTheme = inject(ChartThemeService);
  private readonly destroyRef = inject(DestroyRef);

  private chart: IChartApi | null = null;
  private priceRefs: PriceRecipeRefs | null = null;
  private priceMaRefs: PriceMaRecipeRefs | null = null;
  private readonly bidAsk: BidAskLineState = {
    bidLineRef: null,
    askLineRef: null,
    bidAskSeries: null,
  };
  private resizeObserver: ResizeObserver | null = null;
  private priceScaleSaveInterval: ReturnType<typeof setInterval> | null = null;
  private readonly chartKey = 'price' as const;
  private timeScaleSyncUnsubscribe: (() => void) | null = null;
  private autoFitApplied = false;
  private lastAutoFitOnInit = false;
  private pendingInitialYScale: PendingInitialYScale | null = null;

  private lastCandles: OhlcCandle[] = [];
  private lastPrice: number | null | undefined = null;
  private lastBidPrice: number | null | undefined = null;
  private lastAskPrice: number | null | undefined = null;

  private symbol: string | null = null;
  private exchangeId: number | null = null;
  private interval = '';
  private sectionId: string | null = null;
  private candleMode: PriceCandleMode = DEFAULT_PRICE_CANDLE_MODE;
  private lastSeriesKey = '';
  private lastSeriesBaseKey = '';
  private lastQuoteKey = '';
  private chartWaitAbort: (() => void) | null = null;
  private chartContainer: HTMLElement | null = null;

  private readonly patternPaint = new PricePatternPaint({
    getChart: () => this.chart,
    getMainSeries: () => this.getMainCandlestickSeries(),
    axisLabelTextColor: () => this.chartTheme.chartColors().axisLabel,
  });

  private readonly yLock = new PriceYLock({
    getChart: () => this.chart,
    getMainSeries: () => this.getMainCandlestickSeries(),
    getSymbol: () => this.symbol,
    getExchangeId: () => this.exchangeId,
    getInterval: () => this.interval,
    getChartKey: () => this.chartKey,
    setPriceRange: (from, to) => this.setPriceRange(from, to),
    localStorage: this.localStorage,
  });

  readonly chartShellGeneration = signal(0);
  readonly seriesDataRevision = signal(0);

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

  private rememberCandles(candles: OhlcCandle[]): void {
    this.lastCandles = candles.slice();
  }

  /** Init. */
  init(container: HTMLElement, inputs: PriceChartInputs): void {
    this.applyInstrumentIdentity(inputs);
    if (inputs.loading || inputs.candles.length === 0) return;
    this.ensureChart(container, inputs);
    this.installPriceProbes(inputs);
    this.applySeriesIfNeeded(container, inputs);
  }

  /** Updates . */
  update(container: HTMLElement | null, inputs: PriceChartInputs): void {
    this.applyInstrumentIdentity(inputs);
    if (inputs.loading || inputs.candles.length === 0 || !container) return;
    this.ensureChart(container, inputs);
    this.installPriceProbes(inputs);
    this.applySeriesIfNeeded(container, inputs);
  }

  /** Keeps LWC mounted while loading; destroys on symbol/exchange change. */
  retainWhileLoading(
    sectionId: string | null,
    symbol: string,
    exchangeId: number,
  ): void {
    if (
      this.chart &&
      (this.symbol !== symbol || this.exchangeId !== exchangeId)
    ) {
      this.destroy(sectionId);
    }
    this.symbol = symbol;
    this.exchangeId = exchangeId;
    this.sectionId = sectionId;
  }

  /** Updates bid/ask/last without rebuilding candle series. */
  updateQuotes(
    inputs: Pick<
      PriceChartInputs,
      'candles' | 'lastPrice' | 'bidPrice' | 'askPrice'
    >,
  ): void {
    if (inputs.candles.length === 0 || !this.chart || !this.lastSeriesKey) {
      return;
    }
    const quoteKey = `${inputs.lastPrice ?? ''}:${inputs.bidPrice ?? ''}:${inputs.askPrice ?? ''}`;
    if (quoteKey === this.lastQuoteKey) return;
    this.lastPrice = inputs.lastPrice;
    this.lastBidPrice = inputs.bidPrice;
    this.lastAskPrice = inputs.askPrice;
    this.lastQuoteKey = quoteKey;
    this.refreshBidAsk(inputs.bidPrice, inputs.askPrice);
    applyPriceLineColor(
      this.getMainCandlestickSeries(),
      inputs.candles,
      inputs.lastPrice,
    );
  }

  /** Destroys . */
  destroy(sectionId: string | null): void {
    if (this.chart && chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.log('pane_destroy', {
        paneId: sectionId != null ? priceChartSyncId(sectionId) : 'price',
        symbol: this.symbol,
        exchangeId: this.exchangeId,
      });
    }
    this.cancelChartWait();
    this.autoFitApplied = false;
    this.pendingInitialYScale = null;
    this.yLock.reset();
    if (this.priceScaleSaveInterval) {
      clearInterval(this.priceScaleSaveInterval);
      this.priceScaleSaveInterval = null;
    }
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    clearBidAskLines(this.bidAsk);
    this.patternPaint.discardOnDestroy(this.getMainCandlestickSeries());
    unregisterPriceSyncOnHost(this as never, sectionId);
    if (this.chart) {
      this.chart.remove();
      this.chart = null;
      this.chartContainer = null;
      this.priceRefs = null;
      this.priceMaRefs = null;
    }
    this.lastSeriesKey = '';
    this.lastSeriesBaseKey = '';
    this.lastQuoteKey = '';
    this.lastCandles = [];
    clearHeikinAshiSeriesCache();
  }

  private applyInstrumentIdentity(inputs: PriceChartInputs): void {
    if (
      this.chart &&
      (this.symbol !== inputs.symbol || this.exchangeId !== inputs.exchangeId)
    ) {
      this.destroy(inputs.sectionId);
    }
    if (
      seriesBindClearsStickyAutoFit(
        { interval: this.interval, mode: this.candleMode },
        { interval: inputs.interval, mode: inputs.candleMode },
      )
    ) {
      this.clearStickyAutoFitApplied();
    }
    const intervalChanged = this.interval !== inputs.interval;
    this.symbol = inputs.symbol;
    this.exchangeId = inputs.exchangeId;
    this.interval = inputs.interval;
    this.sectionId = inputs.sectionId;
    if (this.chart && intervalChanged) {
      this.yLock.loadLockState();
      this.yLock.applyLockedRatio();
    }
  }

  /** Clears sticky autofit; next load/mode settle re-runs initial Y fit. */
  clearStickyAutoFitApplied(): void {
    this.autoFitApplied = false;
    this.pendingInitialYScale = null;
  }

  /** On reset price scale. */
  onResetPriceScale(): void {
    const adapter = this.getChartScaleAdapter();
    if (
      !adapter.getMainSeries() ||
      !this.symbol ||
      adapter.getFullDataMinMax().max === adapter.getFullDataMinMax().min
    ) {
      return;
    }
    this.chartScaleActions.applyReset(adapter);
    this.yLock.syncLockedRatioAfterYChange();
  }

  /** Applies auto Y fit via chart scale actions (candles unused; API kept for callers). */
  onAutoFitPriceScale(_candles: OhlcCandle[]): void {
    void _candles;
    const adapter = this.getChartScaleAdapter();
    if (!adapter.getChart() || !adapter.getMainSeries()) return;
    this.chartScaleActions.applyAuto(adapter);
    this.yLock.syncLockedRatioAfterYChange();
    this.logViewportInteraction('autofit');
  }

  /** On toggle lock price bar ratio. */
  onToggleLockPriceBarRatio(): void {
    this.yLock.toggle();
  }

  /** Returns price scale locked. */
  getPriceScaleLocked(): boolean {
    return this.yLock.getLocked();
  }

  /** Probe: live Price Y lock state for `window.__ot.priceLock()`. */
  getPriceLock(): {
    locked: boolean;
    priceRangePerBar: number | null;
  } | null {
    if (!this.chart) {
      return null;
    }
    return {
      locked: this.yLock.priceScaleLocked,
      priceRangePerBar: this.yLock.lockedPriceRangePerBar,
    };
  }

  /** Returns chart scale adapter. */
  getChartScaleAdapter(): ChartScaleAdapter {
    const series = this.getMainCandlestickSeries();
    return {
      getChart: () => this.chart,
      getMainSeries: () => series,
      getChartKey: () => this.chartKey,
      getSymbol: () => this.symbol ?? '',
      getExchangeId: () => this.exchangeId ?? 0,
      getInterval: () => (this.interval ? this.interval : undefined),
      getFullDataMinMax: () =>
        computeDataMinMaxFromCandles(this.lastCandles, this.candleMode, [
          this.lastPrice,
          this.lastBidPrice,
          this.lastAskPrice,
        ]),
      getDataMinMaxInTimeRange: (fromSec, toSec) =>
        computeDataMinMaxInTimeRange(
          this.lastCandles,
          this.candleMode,
          fromSec,
          toSec,
        ),
      setVisibleRange: (from, to) => this.setPriceRange(from, to),
    };
  }

  /** Resize. */
  resize(container: HTMLElement): void {
    if (!this.chart) return;
    this.chart.applyOptions({
      width: container.clientWidth,
      height: container.clientHeight,
    });
    if (
      this.lastBidPrice != null ||
      this.lastAskPrice != null ||
      this.lastPrice != null
    ) {
      this.lastQuoteKey = '';
      this.refreshBidAsk(this.lastBidPrice, this.lastAskPrice);
      applyPriceLineColor(
        this.getMainCandlestickSeries(),
        this.lastCandles,
        this.lastPrice,
      );
    }
    if (
      this.yLock.priceScaleLocked &&
      this.yLock.lockedPriceRangePerBar != null
    ) {
      this.yLock.applyLockedRatio();
    }
  }

  private ensureChart(container: HTMLElement, inputs: PriceChartInputs): void {
    ensurePriceChart(this as never, container, inputs);
  }

  private cancelChartWait(): void {
    this.chartWaitAbort?.();
    this.chartWaitAbort = null;
  }

  private registerPriceSyncIfNeeded(sectionId: string | null): void {
    registerPriceSyncOnHost(this as never, sectionId);
  }

  private getMainCandlestickSeries(): ISeriesApi<'Candlestick'> | null {
    return (
      this.priceRefs?.candlestickSeries ??
      this.priceMaRefs?.candlestickSeries ??
      null
    );
  }

  private applySeriesIfNeeded(
    container: HTMLElement | null,
    inputs: PriceChartInputs,
  ): void {
    applyPriceSeriesIfNeeded(this as never, container, inputs);
  }

  /** Clears pattern overlays. */
  clearPatternOverlays(): void {
    this.patternPaint.clearOverlays();
  }

  /** Applies plan entry zone. */
  applyPlanEntryZone(zone: PlanEntryZone | null): void {
    this.patternPaint.applyPlanEntryZone(zone);
  }

  private retryPendingInitialYScale(): void {
    retryPendingInitialYScale(
      this.pendingInitialYScale,
      this.chartScaleActions,
      () => {
        this.pendingInitialYScale = null;
      },
    );
  }

  private applyYScaleIfNeeded(
    inputs: PriceChartInputs,
    candles: OhlcCandle[],
  ): void {
    this.lastAutoFitOnInit = inputs.autoFitOnInit;
    if (this.yLock.getLocked()) {
      this.yLock.applyLockedRatio();
      return;
    }
    // Policy autofit waits for settle so Y is not applied twice (visible jump).
    if (inputs.autoFitOnInit && this.loadCoordinator.isInitialLoadActive()) {
      return;
    }
    const dataMinMax = computeSeriesMinMax(candles, inputs.candleMode);
    commitPriceYScaleOnLoad({
      inputs,
      dataMin: dataMinMax.min,
      dataMax: dataMinMax.max,
      autoFitApplied: this.autoFitApplied,
      getAdapter: () => this.getChartScaleAdapter(),
      chartScaleActions: this.chartScaleActions,
      markAutoFitApplied: () => {
        this.autoFitApplied = true;
      },
      setPending: (pending) => {
        this.pendingInitialYScale = pending;
      },
    });
  }

  /** Fits unlocked policy Y once after settle finalizes the shared X range. */
  private refreshPolicyYAfterSettle(): void {
    if (this.yLock.getLocked()) {
      this.yLock.applyLockedRatio();
      return;
    }
    if (!this.lastAutoFitOnInit || this.lastCandles.length === 0) {
      return;
    }
    if (this.chartScaleActions.applyAutoIfReady(this.getChartScaleAdapter())) {
      this.autoFitApplied = true;
      this.pendingInitialYScale = null;
    }
  }

  private refreshBidAsk(
    bidPrice: number | null | undefined,
    askPrice: number | null | undefined,
  ): void {
    updateBidAskLines(
      this.bidAsk,
      this.getMainCandlestickSeries(),
      bidPrice,
      askPrice,
      this.chartTheme.chartColors().axisLabel,
    );
  }

  /** Whether has active chart. */
  hasActiveChart(): boolean {
    return this.chart != null && this.getMainCandlestickSeries() != null;
  }

  /** Whether has pattern overlays painted. */
  hasPatternOverlaysPainted(): boolean {
    return this.patternPaint.hasPainted();
  }

  /** Returns visible logical range. */
  getVisibleLogicalRange(): LogicalRange | null {
    const range = this.chart?.timeScale()?.getVisibleLogicalRange() ?? null;
    if (!range || !Number.isFinite(range.from) || !Number.isFinite(range.to)) {
      return null;
    }
    return range;
  }

  /** Applies price overlays. */
  applyPriceOverlays(overlays: PriceOverlay[]): number {
    return this.patternPaint.applyPriceOverlays(overlays);
  }

  /** Applies pattern trendlines. */
  applyPatternTrendlines(
    trendlines: PatternTrendlineOverlay[],
    candles: OhlcCandle[],
    options?: PatternTrendlinePaintOptions,
  ): number {
    return this.patternPaint.applyPatternTrendlines(
      trendlines,
      candles,
      options,
    );
  }

  /** Applies pattern markers. */
  applyPatternMarkers(
    markers: FamilyPrimitive[],
    candles: OhlcCandle[],
    options?: PatternTrendlinePaintOptions,
  ): number {
    return this.patternPaint.applyPatternMarkers(markers, candles, options);
  }

  private startPriceScaleSaveInterval(): void {
    this.priceScaleSaveInterval = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const series = this.getMainCandlestickSeries();
      if (!series || this.yLock.priceScaleLocked || !this.symbol) return;
      const range = series.priceScale().getVisibleRange();
      if (range) {
        this.priceScalePersistence.saveRange(
          this.chartKey,
          { from: range.from, to: range.to },
          this.symbol,
          this.exchangeId ?? 0,
          this.interval || undefined,
        );
      }
    }, CHART_RESIZE_DEBOUNCE_MS);
  }

  private applyLockedRatio(): void {
    this.yLock.applyLockedRatio();
  }

  private setPriceRange(from: number, to: number): void {
    setPriceVisibleRange(() => this.getMainCandlestickSeries(), from, to);
  }

  private sealPriceCandlePaint(
    mode: PriceCandleMode,
    candles: OhlcCandle[],
  ): void {
    sealPriceCandlePaint(this as never, mode, candles);
  }

  /** Log viewport interaction. */
  logViewportInteraction(trigger: 'pan' | 'zoom' | 'autofit'): void {
    logPriceViewportInteraction(this as never, trigger);
  }

  /** Zoom visible logical range. */
  zoomVisibleLogicalRange(factor: number): boolean {
    return zoomPriceVisibleLogicalRange(this as never, factor);
  }

  /** Pan visible logical range. */
  panVisibleLogicalRange(deltaBars: number): boolean {
    return panPriceVisibleLogicalRange(this as never, deltaBars);
  }

  private installPriceProbes(inputs: PriceChartInputs): void {
    // Only the toolbar Price pane owns __ot probes (not Pattern / MA duplicates).
    if (!inputs.useStoredCandleMode) {
      return;
    }
    installPriceChartProbes(this as never);
  }

  /** Applies theme options. */
  applyThemeOptions(): void {
    if (!this.chart) return;
    this.chartTheme.applyToChart(this.chart);
    const shapeChart = this.patternPaint.getPatternShapeChart();
    if (shapeChart) {
      this.chartTheme.applyToChart(shapeChart);
    }
    this.refreshBidAsk(this.lastBidPrice, this.lastAskPrice);
  }
}
