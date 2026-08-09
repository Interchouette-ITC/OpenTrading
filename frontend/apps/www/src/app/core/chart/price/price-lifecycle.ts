// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi, ISeriesApi } from 'lightweight-charts';
import type { OhlcCandle } from '../load/chart.service';
import type { ChartCoreService } from '../load/chart-core.service';
import type { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import {
  createPriceMaSeries,
  createPriceSeries,
  type PriceMaRecipeRefs,
  type PriceRecipeRefs,
} from '../recipes';
import { priceChartSyncId } from '../sync/chart-sync-id.util';
import type { PriceChartInputs } from './price-chart.types';
import type { PriceYLock } from './price-y-lock';

export type PriceLifecycleHost = {
  chart: IChartApi | null;
  priceRefs: PriceRecipeRefs | null;
  priceMaRefs: PriceMaRecipeRefs | null;
  chartContainer: HTMLElement | null;
  lastCandles: OhlcCandle[];
  timeScaleSyncUnsubscribe: (() => void) | null;
  resizeObserver: ResizeObserver | null;
  chartCore: ChartCoreService;
  timeScaleSync: ChartTimeScaleSyncService;
  yLock: PriceYLock;
  chartShellGeneration: { update: (fn: (v: number) => number) => void };
  getMainCandlestickSeries: () => ISeriesApi<'Candlestick'> | null;
  resize: (container: HTMLElement) => void;
  destroy: (sectionId: string | null) => void;
  startPriceScaleSaveInterval: () => void;
};

/** Ensures price chart. */
export function ensurePriceChart(
  host: PriceLifecycleHost,
  container: HTMLElement,
  inputs: PriceChartInputs,
): void {
  const showMa = inputs.showMa;
  if (host.chart) {
    const hasMa = host.priceMaRefs != null;
    if (hasMa === showMa) {
      requestAnimationFrame(() => host.resize(container));
      return;
    }
    host.destroy(inputs.sectionId);
  }
  if (!container) return;

  host.chartContainer = container;
  host.chart = host.chartCore.createChart(container, {
    width: container.clientWidth,
    height: container.clientHeight,
    showTimeAxis: inputs.showTimeAxis,
  });
  host.chartShellGeneration.update((value) => value + 1);

  if (showMa) {
    host.priceMaRefs = createPriceMaSeries(host.chart);
    host.priceRefs = null;
  } else {
    host.priceRefs = createPriceSeries(host.chart);
    host.priceMaRefs = null;
  }

  host.startPriceScaleSaveInterval();
  host.resizeObserver = new ResizeObserver(() => {
    requestAnimationFrame(() => host.resize(container));
  });
  host.resizeObserver.observe(container);
  requestAnimationFrame(() => host.resize(container));
  host.chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
    host.yLock.applyLockedRatio();
  });
  const sid = inputs.sectionId;
  if (sid) {
    ensurePricePaneRegistered(host, sid);
    attachCandlePanSubscription(host, sid);
  }
  host.yLock.loadLockState();
  host.resize(container);
}

/** Ensures price pane registered. */
export function ensurePricePaneRegistered(
  host: PriceLifecycleHost,
  sectionId: string | null,
): void {
  if (!sectionId || !host.chart) return;
  const syncId = priceChartSyncId(sectionId);
  host.timeScaleSync.register(
    syncId,
    () => host.chart,
    () => host.lastCandles.length,
    () => host.getMainCandlestickSeries()?.data()?.length ?? null,
    () => host.getMainCandlestickSeries(),
    () => host.chartContainer,
  );
}

/** Attaches candle pan subscription. */
export function attachCandlePanSubscription(
  host: PriceLifecycleHost,
  sectionId: string,
): void {
  if (!host.chart || host.timeScaleSyncUnsubscribe) return;
  const syncId = priceChartSyncId(sectionId);
  host.timeScaleSyncUnsubscribe =
    host.chart.timeScale().subscribeVisibleLogicalRangeChange(() => {
      const range = host.chart?.timeScale().getVisibleLogicalRange() ?? null;
      host.timeScaleSync.onVisibleLogicalRangeChange(syncId, range);
    }) ?? null;
}

/** Register price sync if needed. */
export function registerPriceSyncIfNeeded(
  host: PriceLifecycleHost,
  sectionId: string | null,
): void {
  if (!sectionId || !host.chart || host.timeScaleSyncUnsubscribe) return;
  ensurePricePaneRegistered(host, sectionId);
  attachCandlePanSubscription(host, sectionId);
}

/** Unregister price sync. */
export function unregisterPriceSync(
  host: PriceLifecycleHost,
  sectionId: string | null,
): void {
  if (host.timeScaleSyncUnsubscribe) {
    host.timeScaleSyncUnsubscribe();
    host.timeScaleSyncUnsubscribe = null;
  }
  if (sectionId) {
    host.timeScaleSync.unregister(priceChartSyncId(sectionId));
  }
}
