// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal } from '@angular/core';
import type { Subscription } from 'rxjs';
import {
  CENTER_SECTIONS_OHLC_LIMIT,
  CENTER_SECTIONS_REST_FALLBACK_DELAY_MS,
} from '../../constants/chart.constants';
import type { MarketType } from '../../market/market-type.util';
import { normalizeMarketType } from '../../market/market-type.util';
import { dedupeOhlcCandlesByOpenTime } from '../price/ohlc-candles.util';
import { ohlcCandlesFingerprint } from '../price/price-candle-series.cache';
import { ChartService, type OhlcCandle } from './chart.service';
import { ChartStreamService } from './chart-stream.service';
import { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import { ChartLoadDiagnosticsService } from './chart-load-diagnostics.service';
import { ChartLoadCoordinatorService } from './chart-load-coordinator.service';
import { alertDiagnostics } from '../../alerts/alert-diagnostics';

export interface CenterChartData {
  candles: OhlcCandle[];
  loading: boolean;
  error: boolean;
  /** Interval committed with candles; unchanged during reload until snapshot applies. */
  interval: string;
  bidPrice?: number | null;
  askPrice?: number | null;
  lastPrice?: number | null;
}

export interface OhlcLoadBindParams {
  symbol: string;
  exchangeId: number;
  interval: string;
  marketType: MarketType;
}

/** Stable cache key for symbol + exchange + market type + interval. */
export function buildOhlcLoadKey(params: OhlcLoadBindParams): string {
  return `${params.symbol}:${params.exchangeId}:${params.marketType}:${params.interval}`;
}

/** Parses a load key produced by {@link buildOhlcLoadKey}. */
export function parseOhlcLoadKey(loadKey: string): OhlcLoadBindParams {
  const intervalSep = loadKey.lastIndexOf(':');
  const marketTypeSep = loadKey.lastIndexOf(':', intervalSep - 1);
  const exchangeSep = loadKey.lastIndexOf(':', marketTypeSep - 1);
  if (exchangeSep < 0 || marketTypeSep < 0 || intervalSep < 0) {
    throw new Error(`invalid OHLC load key: ${loadKey}`);
  }
  return {
    symbol: loadKey.slice(0, exchangeSep),
    exchangeId: Number(loadKey.slice(exchangeSep + 1, marketTypeSep)),
    marketType: normalizeMarketType(
      loadKey.slice(marketTypeSep + 1, intervalSep),
    ),
    interval: loadKey.slice(intervalSep + 1),
  };
}

/** True when load keys share instrument identity and differ only by interval. */
export function isIntervalOnlyOhlcLoadKeyChange(
  previousKey: string,
  nextKey: string,
): boolean {
  if (!previousKey || !nextKey || previousKey === nextKey) {
    return false;
  }
  let previous: OhlcLoadBindParams;
  let next: OhlcLoadBindParams;
  try {
    previous = parseOhlcLoadKey(previousKey);
    next = parseOhlcLoadKey(nextKey);
  } catch {
    return false;
  }
  return (
    previous.symbol === next.symbol &&
    previous.exchangeId === next.exchangeId &&
    previous.marketType === next.marketType &&
    previous.interval !== next.interval
  );
}

export interface OhlcLoadBindResult {
  loadKey: string;
  generation: number;
  rebound: boolean;
}

const EMPTY_CHART_DATA: CenterChartData = {
  candles: [],
  loading: false,
  error: false,
  interval: '',
  bidPrice: null,
  askPrice: null,
  lastPrice: null,
};

/** Owns OHLC WS/REST load lifecycle; survives duplicate Angular effect runs for the same loadKey. */
@Injectable({ providedIn: 'root' })
export class CenterOhlcLoadService {
  private readonly chartService = inject(ChartService);
  private readonly chartStream = inject(ChartStreamService);
  private readonly timeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly loadDiagnostics = inject(ChartLoadDiagnosticsService);
  private readonly loadCoordinator = inject(ChartLoadCoordinatorService);

  readonly data = signal<CenterChartData>({ ...EMPTY_CHART_DATA });

  private loadKey = '';
  private bindGeneration = 0;
  private loadId = '';
  private cancelled = false;
  private hasWsSnapshot = false;
  private candlesSub: Subscription | null = null;
  private restSub: Subscription | null = null;
  private restFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private lastAppliedFingerprint = '';
  private pendingInterval = '';
  private liveTickCounter = 0;

  /** Registers load coordinator commit and settle handlers. */
  constructor() {
    this.loadCoordinator.setCommitHandler((offer) => {
      this.applyCommittedSnapshot(offer.candles, offer.source);
    });
    this.loadCoordinator.setSettleHandler(({ source, candleCount }) => {
      this.loadDiagnostics.endLoad({
        loadId: this.loadId,
        source,
        candleCount,
      });
    });
  }

  /** Starts or rebinds OHLC WS/REST load for the given instrument and interval. */
  bind(params: OhlcLoadBindParams): OhlcLoadBindResult {
    const loadKey = buildOhlcLoadKey(params);
    if (loadKey === this.loadKey) {
      this.bindGeneration += 1;
      if (this.loadDiagnostics.isEnabled()) {
        this.loadDiagnostics.log('load_rebound', {
          loadKey,
          bindGeneration: this.bindGeneration,
          loadId: this.loadId,
        });
      }
      return { loadKey, generation: this.bindGeneration, rebound: true };
    }

    const previousKey = this.loadKey;
    if (isIntervalOnlyOhlcLoadKeyChange(previousKey, loadKey)) {
      this.timeScaleSync.captureViewportCarryForIntervalChange();
    } else {
      this.timeScaleSync.clearViewportCarry();
    }

    this.teardown();
    this.loadKey = loadKey;
    this.bindGeneration = 1;
    this.cancelled = false;
    this.hasWsSnapshot = false;
    this.lastAppliedFingerprint = '';

    this.loadId = this.loadDiagnostics.beginLoad({
      symbol: params.symbol,
      exchangeId: params.exchangeId,
      interval: params.interval,
      loadKey,
      effectGeneration: this.bindGeneration,
    });

    this.pendingInterval = params.interval;
    this.timeScaleSync.clearAuthoritativeRange();
    this.timeScaleSync.pauseSync();
    this.loadCoordinator.beginLoad(this.loadId);
    // Keep previous candles while the next snapshot load is in progress.
    this.data.update((prev) => ({
      ...prev,
      loading: true,
      error: false,
    }));

    this.chartStream.subscribe(
      params.symbol,
      params.exchangeId,
      params.interval,
      CENTER_SECTIONS_OHLC_LIMIT,
      params.marketType,
    );

    this.candlesSub = this.chartStream.candles$.subscribe((candles) => {
      if (this.cancelled) return;
      if (candles.length === 0) return;
      this.ingestSnapshot(candles, 'ws');
    });

    this.restFallbackTimer = setTimeout(
      () => this.startRestFallback(params),
      CENTER_SECTIONS_REST_FALLBACK_DELAY_MS,
    );

    return { loadKey, generation: this.bindGeneration, rebound: false };
  }

  /** Tears down the load when the bind generation still matches after a microtask. */
  scheduleRelease(loadKey: string, generation: number): void {
    queueMicrotask(() => {
      if (this.loadKey !== loadKey || this.bindGeneration !== generation) {
        return;
      }
      this.teardown();
    });
  }

  /** Stops subscriptions and resets chart data to empty defaults. */
  clear(): void {
    this.teardown();
    this.loadKey = '';
    this.bindGeneration = 0;
    this.data.set({ ...EMPTY_CHART_DATA });
  }

  private ingestSnapshot(candles: OhlcCandle[], source: 'ws' | 'rest'): void {
    const fingerprint = ohlcCandlesFingerprint(candles);
    if (
      fingerprint === this.lastAppliedFingerprint &&
      this.lastAppliedFingerprint !== ''
    ) {
      if (this.loadDiagnostics.isEnabled()) {
        this.loadDiagnostics.log('candles_skipped_duplicate', {
          loadId: this.loadId,
          source,
          count: candles.length,
          fingerprint,
        });
      }
      return;
    }

    if (source === 'ws') {
      this.hasWsSnapshot = true;
    }

    this.lastAppliedFingerprint = fingerprint;

    if (this.loadCoordinator.isInitialLoadActive()) {
      if (this.loadDiagnostics.isEnabled()) {
        this.loadDiagnostics.log('candles_received', {
          loadId: this.loadId,
          source,
          count: candles.length,
          fingerprint,
        });
      }
      this.loadCoordinator.offerSnapshot({
        candles,
        source,
      });
      return;
    }

    if (this.loadDiagnostics.isEnabled()) {
      this.loadDiagnostics.log('candles_received', {
        loadId: this.loadId,
        source,
        count: candles.length,
        fingerprint,
      });
    }
    this.applyCommittedSnapshot(candles, source);
  }

  private applyCommittedSnapshot(
    candles: OhlcCandle[],
    source: 'ws' | 'rest',
  ): void {
    if (this.cancelled) return;
    const normalized = dedupeOhlcCandlesByOpenTime(candles);
    if (
      normalized.length !== candles.length &&
      this.loadDiagnostics.isEnabled()
    ) {
      this.loadDiagnostics.log('candles_deduped_by_open_time', {
        loadId: this.loadId,
        source,
        beforeCount: candles.length,
        afterCount: normalized.length,
      });
    }

    const liveUpdate = !this.loadCoordinator.isInitialLoadActive();
    const prevCandles = liveUpdate ? this.data().candles : [];
    const prevCount = prevCandles.length;
    const newCount = normalized.length;
    const newCandle =
      liveUpdate &&
      (newCount > prevCount ||
        (normalized[normalized.length - 1]?.open_time ?? 0) >
          (prevCandles[prevCandles.length - 1]?.open_time ?? 0));
    const tickId = liveUpdate
      ? `${normalized[normalized.length - 1]?.open_time ?? 0}:${newCount}`
      : '';

    if (liveUpdate && this.loadDiagnostics.isEnabled()) {
      this.loadDiagnostics.log('live_tick_ingress', {
        tickId,
        prevCount,
        newCount,
        newCandle,
        formingOpenTime: normalized[normalized.length - 1]?.open_time ?? null,
        source,
      });
    }

    if (liveUpdate) {
      const numericTickId = ++this.liveTickCounter;
      const tailOpenTimeMs = normalized[normalized.length - 1]?.open_time ?? 0;
      const prevTailOpenTimeMs =
        prevCandles[prevCandles.length - 1]?.open_time ?? tailOpenTimeMs;
      const barIntervalSec =
        tailOpenTimeMs > prevTailOpenTimeMs
          ? Math.max(
              1,
              Math.round((tailOpenTimeMs - prevTailOpenTimeMs) / 1000),
            )
          : 60;
      this.timeScaleSync.beginLiveTick(
        numericTickId,
        prevCount,
        newCount,
        tailOpenTimeMs,
        prevTailOpenTimeMs,
        barIntervalSec,
      );
    }

    this.data.update((prev) => ({
      ...prev,
      candles: normalized,
      loading: false,
      error: false,
      interval: this.pendingInterval,
    }));

    const forming = normalized[normalized.length - 1];
    if (this.loadKey) {
      alertDiagnostics.updateChartStatus({
        loadKey: this.loadKey,
        formingOpenTime: forming?.open_time ?? null,
      });
    }
  }

  private startRestFallback(params: OhlcLoadBindParams): void {
    if (this.cancelled || this.hasWsSnapshot || this.restSub) return;
    this.restSub = this.chartService
      .getOhlc(
        params.symbol,
        params.exchangeId,
        params.marketType,
        params.interval,
        CENTER_SECTIONS_OHLC_LIMIT,
      )
      .subscribe({
        next: (candles) => {
          if (this.cancelled) return;
          if (candles.length === 0) {
            this.data.update((prev) => ({
              ...prev,
              loading: false,
              error: prev.candles.length === 0,
            }));
            if (this.loadCoordinator.isInitialLoadActive()) {
              this.loadCoordinator.reset();
            }
            return;
          }
          if (this.hasWsSnapshot && this.data().candles.length > 0) {
            this.data.update((prev) => ({ ...prev, loading: false }));
            return;
          }
          this.ingestSnapshot(candles, 'rest');
        },
        error: () => {
          if (this.cancelled) return;
          this.data.update((prev) => ({
            ...prev,
            loading: false,
            error: prev.candles.length === 0,
          }));
          if (this.loadCoordinator.isInitialLoadActive()) {
            this.loadCoordinator.reset();
          }
        },
      });
  }

  private teardown(): void {
    this.cancelled = true;
    this.loadCoordinator.reset();
    if (this.restFallbackTimer !== null) {
      clearTimeout(this.restFallbackTimer);
      this.restFallbackTimer = null;
    }
    this.candlesSub?.unsubscribe();
    this.candlesSub = null;
    this.restSub?.unsubscribe();
    this.restSub = null;
    this.loadKey = '';
  }
}
