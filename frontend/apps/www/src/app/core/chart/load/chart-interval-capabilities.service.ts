// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, effect } from '@angular/core';
import { ExchangeService } from '../../market/exchange.service';
import { ChartSelectionService } from './chart-selection.service';
import { ChartIntervalService } from './chart-interval.service';
import {
  PRECOMPUTE_INTERVALS,
  toolbarValueToApiInterval,
} from '../../types/timeframe.types';
import { DEFAULT_DETAIL_SELECTION } from '../../constants/first-load.defaults';

/** Full catalog when exchange metadata is not loaded yet (toolbar re-evaluates once `/markets/exchanges` returns). */
const ALL_API_INTERVALS = PRECOMPUTE_INTERVALS;

/** Resolves which chart intervals are available for the active exchange. */
@Injectable({
  providedIn: 'root',
})
export class ChartIntervalCapabilitiesService {
  private readonly exchangeService = inject(ExchangeService);
  private readonly chartSelection = inject(ChartSelectionService);
  private readonly chartInterval = inject(ChartIntervalService);

  /** Loads exchanges and resets interval when the current API interval is unsupported. */
  constructor() {
    void this.exchangeService.load();
    effect(() => {
      const exchangeId =
        this.chartSelection.selection()?.exchangeId ??
        DEFAULT_DETAIL_SELECTION.exchangeId;
      const apiInterval = this.chartInterval.apiInterval();
      // Re-run when exchange list (supported_intervals) finishes loading from API.
      void this.exchangeService.exchanges();
      if (!this.isApiIntervalSupported(exchangeId, apiInterval)) {
        this.chartInterval.setInterval('1D');
      }
    });
  }

  /** API intervals supported for OHLC on the given exchange. */
  supportedApiIntervalsFor(exchangeId: number): ReadonlySet<string> {
    const entry = this.exchangeService.entryFor(exchangeId);
    if (entry?.supported_intervals?.length) {
      return new Set(entry.supported_intervals);
    }
    return new Set(ALL_API_INTERVALS);
  }

  /** Returns whether `apiInterval` is in the exchange supported-interval set. */
  isApiIntervalSupported(exchangeId: number, apiInterval: string): boolean {
    return this.supportedApiIntervalsFor(exchangeId).has(apiInterval);
  }

  /** Maps a toolbar interval value to API form and checks exchange support. */
  isToolbarValueSupported(exchangeId: number, toolbarValue: string): boolean {
    const apiInterval = toolbarValueToApiInterval(toolbarValue);
    return this.isApiIntervalSupported(exchangeId, apiInterval);
  }

  /** Human-readable reason when a toolbar interval is disabled. */
  disabledReason(
    exchangeId: number,
    _label: string,
    ariaLabel: string,
  ): string {
    const exchange = this.exchangeService.getLabel(exchangeId);
    return `${ariaLabel} — not available on ${exchange}`;
  }

  /** Toolbar options annotated with disabled state for the given exchange. */
  toolbarOptionsForExchange(
    exchangeId: number,
    options: ReadonlyArray<{
      value: string;
      label: string;
      ariaLabel: string;
    }>,
  ): Array<{
    value: string;
    label: string;
    ariaLabel: string;
    disabled: boolean;
    title: string;
  }> {
    return options.map((opt) => {
      const disabled = !this.isToolbarValueSupported(exchangeId, opt.value);
      return {
        ...opt,
        disabled,
        title: disabled
          ? this.disabledReason(exchangeId, opt.label, opt.ariaLabel)
          : opt.ariaLabel,
      };
    });
  }

  /** Precompute interval strings filtered for the given exchange. */
  precomputeIntervalsFor(exchangeId: number): readonly string[] {
    const supported = this.supportedApiIntervalsFor(exchangeId);
    return ALL_API_INTERVALS.filter((i) => supported.has(i));
  }
}
