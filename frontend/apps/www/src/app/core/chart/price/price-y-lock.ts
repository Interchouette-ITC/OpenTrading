// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi, ISeriesApi } from 'lightweight-charts';
import type { LocalStorageService } from '../../shell/local-storage.service';
import {
  captureLockedRatio,
  computeLockedRatioYRange,
} from './chart-price-lock.util';
import { CHART_PRICE_SCALE_LOCK_STORAGE_PREFIX } from '../../constants/storage-keys';

export type PriceYLockDeps = {
  getChart: () => IChartApi | null;
  getMainSeries: () => ISeriesApi<'Candlestick'> | null;
  getSymbol: () => string | null;
  getExchangeId: () => number | null;
  getInterval: () => string;
  getChartKey: () => string;
  setPriceRange: (from: number, to: number) => void;
  localStorage: LocalStorageService;
};

/** Persists and applies locked price-range-per-bar ratio. */
export class PriceYLock {
  priceScaleLocked = false;
  lockedPriceRangePerBar: number | null = null;
  lockedLastAppliedBarSpan: number | null = null;

  /** Stores injected chart and storage dependencies. */
  constructor(private readonly deps: PriceYLockDeps) {}

  /** Clears lock state and cached ratio values. */
  reset(): void {
    this.priceScaleLocked = false;
    this.lockedPriceRangePerBar = null;
    this.lockedLastAppliedBarSpan = null;
  }

  /** Returns whether the price scale ratio lock is active. */
  getLocked(): boolean {
    return this.priceScaleLocked;
  }

  /** Toggles lock on or off, capturing or clearing the locked ratio. */
  toggle(): void {
    const chart = this.deps.getChart();
    const series = this.deps.getMainSeries();
    if (!chart || !series) {
      return;
    }
    if (this.priceScaleLocked) {
      this.priceScaleLocked = false;
      this.lockedPriceRangePerBar = null;
      this.lockedLastAppliedBarSpan = null;
      this.persistLockState();
    } else {
      this.priceScaleLocked = true;
      if (!this.captureLockedRatioFromChart()) {
        this.priceScaleLocked = false;
        return;
      }
      this.persistLockState();
    }
  }

  /** Restores lock state and ratio from localStorage for the current chart key. */
  loadLockState(): void {
    const key = this.lockStorageKey();
    if (!key) return;
    const saved = this.deps.localStorage.get<{
      locked?: boolean;
      priceRangePerBar?: number;
    } | null>(key, null);
    const ratio =
      saved != null &&
      typeof saved.priceRangePerBar === 'number' &&
      Number.isFinite(saved.priceRangePerBar) &&
      saved.priceRangePerBar > 0
        ? saved.priceRangePerBar
        : null;
    const locked = saved?.locked === true && ratio != null;
    this.priceScaleLocked = locked;
    this.lockedPriceRangePerBar = locked ? ratio : null;
    if (locked) {
      const logicalRange = this.deps
        .getChart()
        ?.timeScale()
        .getVisibleLogicalRange();
      if (logicalRange) {
        const barSpan = logicalRange.to - logicalRange.from;
        if (barSpan > 0) {
          this.lockedLastAppliedBarSpan = barSpan;
        }
      }
    } else {
      this.lockedLastAppliedBarSpan = null;
    }
  }

  /** Writes or removes lock state in localStorage for the current chart key. */
  persistLockState(): void {
    const key = this.lockStorageKey();
    if (!key) return;
    if (!this.priceScaleLocked || this.lockedPriceRangePerBar == null) {
      this.deps.localStorage.remove(key);
      return;
    }
    this.deps.localStorage.set(key, {
      locked: true,
      priceRangePerBar: this.lockedPriceRangePerBar,
    });
  }

  /** Reads visible price and logical ranges and stores the captured ratio. */
  captureLockedRatioFromChart(): boolean {
    const chart = this.deps.getChart();
    const series = this.deps.getMainSeries();
    if (!chart || !series) {
      return false;
    }
    const priceRange = series.priceScale().getVisibleRange();
    const logicalRange = chart.timeScale().getVisibleLogicalRange();
    if (!priceRange || !logicalRange) {
      return false;
    }
    const captured = captureLockedRatio({
      priceFrom: priceRange.from,
      priceTo: priceRange.to,
      logicalFrom: logicalRange.from,
      logicalTo: logicalRange.to,
    });
    if (!captured.ok) {
      return false;
    }
    this.lockedPriceRangePerBar = captured.priceRangePerBar;
    this.lockedLastAppliedBarSpan = captured.barSpan;
    return true;
  }

  /** Re-captures ratio after manual Y-axis changes when lock is active. */
  syncLockedRatioAfterYChange(): void {
    if (!this.priceScaleLocked) {
      return;
    }
    requestAnimationFrame(() => {
      if (!this.priceScaleLocked) {
        return;
      }
      if (this.captureLockedRatioFromChart()) {
        this.persistLockState();
      }
    });
  }

  /** Applies the locked price-range-per-bar ratio to the current visible bar span. */
  applyLockedRatio(): void {
    if (!this.priceScaleLocked || this.lockedPriceRangePerBar == null) {
      return;
    }
    const series = this.deps.getMainSeries();
    if (!series) return;
    const chart = this.deps.getChart();
    if (!chart) return;
    const logicalRange = chart.timeScale().getVisibleLogicalRange();
    if (!logicalRange) return;
    const barSpan = logicalRange.to - logicalRange.from;
    const currentRange = series.priceScale().getVisibleRange();
    if (!currentRange) return;
    const result = computeLockedRatioYRange({
      locked: this.priceScaleLocked,
      priceRangePerBar: this.lockedPriceRangePerBar,
      lastAppliedBarSpan: this.lockedLastAppliedBarSpan,
      barSpan,
      currentPriceFrom: currentRange.from,
      currentPriceTo: currentRange.to,
    });
    if (result.action === 'skip') {
      return;
    }
    this.lockedLastAppliedBarSpan = result.barSpan;
    this.deps.setPriceRange(result.from, result.to);
  }

  private lockStorageKey(): string | null {
    const symbol = this.deps.getSymbol();
    if (!symbol) return null;
    const interval = this.deps.getInterval() || '';
    return `${CHART_PRICE_SCALE_LOCK_STORAGE_PREFIX}:${this.deps.getChartKey()}:${symbol}:${
      this.deps.getExchangeId() ?? 0
    }:${interval}`;
  }
}
