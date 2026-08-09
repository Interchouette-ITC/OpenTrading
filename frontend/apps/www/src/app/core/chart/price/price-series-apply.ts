// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi, ISeriesApi } from 'lightweight-charts';
import type { OhlcCandle } from '../load/chart.service';
import type { ChartLoadCoordinatorService } from '../load/chart-load-coordinator.service';
import { chartLoadDiagnostics } from '../load/chart-load-diagnostics';
import { snapshotChartViewport } from '../load/chart-load-diagnostics-snapshot';
import type { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import type { PriceCandleMode } from '../../types/center-chart.types';
import {
  canIncrementallyApplyToSeries,
  requiresFullSeriesRefresh,
} from './candle-close.util';
import { paneReadyBlockedReason } from '../load/chart-load-pane-ready.util';
import { ohlcCandlesFingerprint } from './price-candle-series.cache';
import { priceChartSyncId } from '../sync/chart-sync-id.util';
import { isOtTimingEnabled, otTimingSpan } from '../../logging';
import {
  CANDLESTICK_OPTIONS,
  setPriceData,
  setPriceMaData,
  updatePriceLastBar,
  type PriceMaRecipeRefs,
  type PriceRecipeRefs,
} from '../recipes';
import type { PriceChartInputs } from './price-chart.types';
import {
  capturePriceModeCarry,
  restorePriceModeCarry,
} from './price-mode-carry';

export type PriceSeriesApplyHost = {
  chart: IChartApi | null;
  priceRefs: PriceRecipeRefs | null;
  priceMaRefs: PriceMaRecipeRefs | null;
  chartContainer: HTMLElement | null;
  lastCandles: OhlcCandle[];
  candleMode: PriceCandleMode;
  lastSeriesKey: string;
  lastSeriesBaseKey: string;
  lastQuoteKey: string;
  seriesDataRevision: { update: (fn: (v: number) => number) => void };
  rememberCandles: (candles: OhlcCandle[]) => void;
  getMainCandlestickSeries: () => ISeriesApi<'Candlestick'> | null;
  resize: (container: HTMLElement) => void;
  applyYScaleIfNeeded: (
    inputs: PriceChartInputs,
    candles: OhlcCandle[],
  ) => void;
  sealPriceCandlePaint: (mode: PriceCandleMode, candles: OhlcCandle[]) => void;
  timeScaleSync: ChartTimeScaleSyncService;
  loadCoordinator: ChartLoadCoordinatorService;
  registerPriceSyncIfNeeded: (sectionId: string | null) => void;
  retryPendingInitialYScale: () => void;
};

/** Applies full or incremental candle series data to the price pane. */
export function applyPriceSeriesIfNeeded(
  host: PriceSeriesApplyHost,
  container: HTMLElement | null,
  inputs: PriceChartInputs,
): void {
  const { candles } = inputs;
  if (candles.length === 0) return;

  host.registerPriceSyncIfNeeded(inputs.sectionId);
  const mainSeries = host.getMainCandlestickSeries();
  try {
    mainSeries?.applyOptions({ ...CANDLESTICK_OPTIONS });
  } catch {
    // Series not ready.
  }

  const seriesBaseKey = `${inputs.symbol}:${inputs.exchangeId}:${inputs.interval}:${inputs.candleMode}:${inputs.showMa}`;
  const seriesKey = `${seriesBaseKey}:${ohlcCandlesFingerprint(candles)}`;
  const skipped = seriesKey === host.lastSeriesKey;
  const paneId =
    inputs.sectionId != null ? priceChartSyncId(inputs.sectionId) : 'price';
  const series = host.getMainCandlestickSeries();
  const seriesLengthBefore = series?.data()?.length ?? null;
  if (chartLoadDiagnostics.isEnabled()) {
    chartLoadDiagnostics.logPaneSetData(
      'before',
      snapshotChartViewport(
        paneId,
        host.chart,
        candles.length,
        seriesLengthBefore,
      ),
      { skipped, seriesKey },
    );
  }
  if (
    !skipped &&
    !inputs.showMa &&
    host.priceRefs &&
    seriesBaseKey === host.lastSeriesBaseKey &&
    host.lastCandles.length > 0 &&
    !requiresFullSeriesRefresh(host.lastCandles, candles) &&
    canIncrementallyApplyToSeries(seriesLengthBefore, host.lastCandles, candles)
  ) {
    host.timeScaleSync.runWithoutRangePropagation(() => {
      const t0 = performance.now();
      applyIncrementalCandleUpdate(host, candles, inputs.candleMode, container);
      if (isOtTimingEnabled()) {
        otTimingSpan('pane:price:setData_incremental', performance.now() - t0, {
          section: 'pane_price',
          candles: candles.length,
        });
      }
      applyPendingViewportCarryIfLoading(
        host,
        paneId,
        inputs.sectionId,
        candles.length,
      );
    });
    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.logPaneApply(paneId, 'incremental', {
        candleCount: candles.length,
      });
    }
    host.rememberCandles(candles);
    host.lastSeriesKey = seriesKey;
    host.lastSeriesBaseKey = seriesBaseKey;
    host.sealPriceCandlePaint(inputs.candleMode, candles);
    notifyPaneReadyIfLoading(host, inputs.sectionId, container);
    notifyLiveDataAppliedIfNeeded(host, inputs.sectionId);
    return;
  }
  if (skipped) {
    if (chartLoadDiagnostics.isEnabled()) {
      chartLoadDiagnostics.logPaneApply(paneId, 'skipped', {
        skipReason: 'seriesKey',
      });
    }
    notifyPaneReadyIfLoading(host, inputs.sectionId, container);
    notifyLiveDataAppliedIfNeeded(host, inputs.sectionId);
    return;
  }

  const modeChanged = host.candleMode !== inputs.candleMode;
  const modeCarry = modeChanged ? capturePriceModeCarry(host.chart) : null;

  host.rememberCandles(candles);
  host.candleMode = inputs.candleMode;
  host.lastSeriesKey = seriesKey;
  host.lastSeriesBaseKey = seriesBaseKey;
  host.lastQuoteKey = '';

  host.timeScaleSync.runWithoutRangePropagation(() => {
    const t0 = performance.now();
    if (host.priceMaRefs) {
      setPriceMaData(host.priceMaRefs, candles);
    } else if (host.priceRefs) {
      setPriceData(host.priceRefs, candles, inputs.candleMode);
    }
    if (isOtTimingEnabled()) {
      otTimingSpan('pane:price:setData_full', performance.now() - t0, {
        section: 'pane_price',
        candles: candles.length,
        mode: inputs.candleMode,
      });
    }
    if (modeCarry) {
      const restored = restorePriceModeCarry(host.chart, modeCarry);
      if (restored && inputs.sectionId) {
        host.timeScaleSync.publishCandleRangeFromPane(paneId, restored);
      }
    }
    applyPendingViewportCarryIfLoading(
      host,
      paneId,
      inputs.sectionId,
      candles.length,
    );
  });
  if (chartLoadDiagnostics.isEnabled()) {
    chartLoadDiagnostics.logPaneApply(paneId, 'full', {
      candleCount: candles.length,
    });
  }

  if (container) {
    host.resize(container);
  }

  if (host.chart && inputs.showTimeAxis) {
    host.chart.applyOptions({ timeScale: { timeVisible: true } });
  }

  host.applyYScaleIfNeeded(inputs, candles);

  if (container) {
    host.resize(container);
  }

  const seriesAfter = host.getMainCandlestickSeries();
  const seriesLengthAfter = seriesAfter?.data()?.length ?? null;
  if (chartLoadDiagnostics.isEnabled()) {
    chartLoadDiagnostics.logPaneSetData(
      'after',
      snapshotChartViewport(
        paneId,
        host.chart,
        candles.length,
        seriesLengthAfter,
      ),
      { skipped: false, seriesKey },
    );
  }
  host.sealPriceCandlePaint(inputs.candleMode, candles);
  notifyPaneReadyIfLoading(host, inputs.sectionId, container);
  notifyLiveDataAppliedIfNeeded(host, inputs.sectionId);
  host.seriesDataRevision.update((value) => value + 1);
}

function applyIncrementalCandleUpdate(
  host: PriceSeriesApplyHost,
  candles: OhlcCandle[],
  mode: PriceCandleMode,
  container: HTMLElement | null,
): boolean {
  if (!host.chart || !host.priceRefs) {
    return false;
  }
  updatePriceLastBar(host.priceRefs, candles, mode);
  if (container) {
    host.resize(container);
  }
  return true;
}

/** Applies last-bar update when chart + price refs are ready. */
export function applyIncrementalPriceCandleUpdate(
  host: Pick<PriceSeriesApplyHost, 'chart' | 'priceRefs' | 'resize'>,
  candles: OhlcCandle[],
  mode: PriceCandleMode,
  container: HTMLElement | null,
): boolean {
  return applyIncrementalCandleUpdate(
    host as PriceSeriesApplyHost,
    candles,
    mode,
    container,
  );
}

function applyPendingViewportCarryIfLoading(
  host: PriceSeriesApplyHost,
  paneId: string,
  sectionId: string | null,
  candleCount: number,
): void {
  if (!sectionId || !host.loadCoordinator.isInitialLoadActive()) {
    return;
  }
  host.timeScaleSync.applyPendingViewportCarryToPane(paneId, candleCount);
}

function notifyPaneReadyIfLoading(
  host: PriceSeriesApplyHost,
  sectionId: string | null,
  container: HTMLElement | null = null,
): void {
  if (!sectionId || !host.loadCoordinator.isInitialLoadActive()) {
    return;
  }

  const paneId = priceChartSyncId(sectionId);
  const layoutContainer = container ?? host.chartContainer;
  const blockReason = paneReadyBlockedReason(layoutContainer, host.chart);
  if (blockReason != null) {
    if (chartLoadDiagnostics.isEnabled()) {
      const logicalTo =
        host.chart?.timeScale()?.getVisibleLogicalRange()?.to ?? null;
      chartLoadDiagnostics.log('pane_ready_blocked', {
        paneId,
        reason: blockReason,
        containerWidth: layoutContainer?.clientWidth ?? 0,
        containerHeight: layoutContainer?.clientHeight ?? 0,
        logicalTo,
      });
    }
    return;
  }

  host.loadCoordinator.notifyPaneReady(paneId);
  host.retryPendingInitialYScale();
}

function notifyLiveDataAppliedIfNeeded(
  host: PriceSeriesApplyHost,
  sectionId: string | null,
): void {
  if (!sectionId || host.loadCoordinator.isInitialLoadActive()) {
    return;
  }
  const tickId = host.timeScaleSync.getCurrentLiveTickId();
  if (tickId === 0) {
    return;
  }
  host.timeScaleSync.notifyLiveDataApplied(priceChartSyncId(sectionId), tickId);
}
