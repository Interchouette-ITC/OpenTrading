// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi, ISeriesApi } from 'lightweight-charts';
import type { OhlcCandle } from '../load/chart.service';
import { chartLoadDiagnostics } from '../load/chart-load-diagnostics';
import { snapshotChartViewport } from '../load/chart-load-diagnostics-snapshot';
import { PriceCandleMode } from '../../types/center-chart.types';
import { buildPriceCandlestickData } from '../indicators/indicator-data.util';
import { buildPriceCandlePaintSeal } from './price-candle-paint-seal.util';
import { priceChartSyncId } from '../sync/chart-sync-id.util';
import { registerPriceProbes } from '../probes';
import type { OtPriceLock } from '../probes';

export type PriceProbesHost = {
  chart: IChartApi | null;
  sectionId: string | null;
  lastCandles: OhlcCandle[];
  candleMode: PriceCandleMode;
  getMainCandlestickSeries: () => ISeriesApi<'Candlestick'> | null;
  getPriceLock: () => OtPriceLock | null;
  onToggleLockPriceBarRatio: () => void;
  getPriceScaleLocked: () => boolean;
  onAutoFitPriceScale: (candles: OhlcCandle[]) => void;
};

/** Read live price y. */
export function readLivePriceY(
  series: ISeriesApi<'Candlestick'> | null,
): { from: number; to: number; span: number } | null {
  if (!series) {
    return null;
  }
  try {
    const range = series.priceScale().getVisibleRange();
    if (!range) {
      return null;
    }
    return {
      from: range.from,
      to: range.to,
      span: range.to - range.from,
    };
  } catch {
    return null;
  }
}

/** Seal price candle paint. */
export function sealPriceCandlePaint(
  host: PriceProbesHost,
  mode: PriceCandleMode,
  candles: OhlcCandle[],
): void {
  if (!chartLoadDiagnostics.isEnabled()) {
    return;
  }
  if (mode !== PriceCandleMode.Candles && mode !== PriceCandleMode.HeikinAshi) {
    return;
  }
  const data = buildPriceCandlestickData(candles, mode);
  const points = data.filter(
    (
      bar,
    ): bar is {
      time: (typeof bar)['time'];
      open: number;
      high: number;
      low: number;
      close: number;
    } =>
      'open' in bar &&
      typeof bar.open === 'number' &&
      typeof bar.high === 'number' &&
      typeof bar.low === 'number' &&
      typeof bar.close === 'number',
  );
  const seal = buildPriceCandlePaintSeal(
    mode,
    points,
    readLivePriceY(host.getMainCandlestickSeries()),
  );
  chartLoadDiagnostics.log(seal.event, { ...seal });
}

/** Log price viewport interaction. */
export function logPriceViewportInteraction(
  host: PriceProbesHost,
  trigger: 'pan' | 'zoom' | 'autofit',
): void {
  if (!chartLoadDiagnostics.isEnabled()) {
    return;
  }
  const paneId =
    host.sectionId != null ? priceChartSyncId(host.sectionId) : 'price';
  const liveY = readLivePriceY(host.getMainCandlestickSeries());
  chartLoadDiagnostics.log('viewport_interaction', {
    trigger,
    paneId,
    candleCount: host.lastCandles.length,
    mode: host.candleMode,
    liveY,
    viewport: snapshotChartViewport(
      paneId,
      host.chart,
      host.lastCandles.length,
      host.getMainCandlestickSeries()?.data()?.length ?? null,
    ),
  });
}

/** Zoom price visible logical range. */
export function zoomPriceVisibleLogicalRange(
  host: PriceProbesHost,
  factor: number,
): boolean {
  const timeScale = host.chart?.timeScale();
  const range = timeScale?.getVisibleLogicalRange();
  if (!timeScale || !range || !Number.isFinite(factor) || factor <= 0) {
    return false;
  }
  const span = range.to - range.from;
  if (!(span > 0)) {
    return false;
  }
  const mid = (range.from + range.to) / 2;
  const half = (span * factor) / 2;
  timeScale.setVisibleLogicalRange({ from: mid - half, to: mid + half });
  logPriceViewportInteraction(host, 'zoom');
  return true;
}

/** Pan price visible logical range. */
export function panPriceVisibleLogicalRange(
  host: PriceProbesHost,
  deltaBars: number,
): boolean {
  const timeScale = host.chart?.timeScale();
  const range = timeScale?.getVisibleLogicalRange();
  if (!timeScale || !range || !Number.isFinite(deltaBars)) {
    return false;
  }
  timeScale.setVisibleLogicalRange({
    from: range.from + deltaBars,
    to: range.to + deltaBars,
  });
  logPriceViewportInteraction(host, 'pan');
  return true;
}

/** Install price chart probes. */
export function installPriceChartProbes(host: PriceProbesHost): void {
  registerPriceProbes({
    priceY: () => readLivePriceY(host.getMainCandlestickSeries()),
    priceLock: () => host.getPriceLock(),
    togglePriceLock: () => {
      host.onToggleLockPriceBarRatio();
      return host.getPriceScaleLocked();
    },
    autofit: () => host.onAutoFitPriceScale(host.lastCandles),
    zoom: (factor = 0.7) => zoomPriceVisibleLogicalRange(host, factor),
    pan: (deltaBars = -5) => panPriceVisibleLogicalRange(host, deltaBars),
    logViewportInteraction: (trigger) =>
      logPriceViewportInteraction(host, trigger),
  });
}
