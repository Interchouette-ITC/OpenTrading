// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  inject,
  ChangeDetectionStrategy,
  computed,
} from '@angular/core';
import { ChartIntervalService } from '../../core/chart/load/chart-interval.service';
import { ChartSelectionService } from '../../core/chart/load/chart-selection.service';
import { ChartIntervalCapabilitiesService } from '../../core/chart/load/chart-interval-capabilities.service';
import { ExchangeService } from '../../core/market/exchange.service';
import { TIMEFRAME_OPTIONS } from '../../core/types/timeframe.types';
import { DEFAULT_DETAIL_SELECTION } from '../../core/constants/first-load.defaults';

/** Single interval option. */
export interface ChartIntervalOption {
  value: string;
  label: string;
  ariaLabel: string;
}

/** Toolbar interval option with disabled state for the active exchange. */
export interface ChartIntervalToolbarOption extends ChartIntervalOption {
  disabled: boolean;
  title: string;
}

/**
 * Intervals: 1m–30m (incl. 15m), 1h–12h, D, W, M, 3M.
 * Disabled per exchange via supported_intervals from /markets/exchanges (backend OhlcPolicy).
 * Derived from TIMEFRAME_OPTIONS so toolbar, precompute config, and screenshots share one catalog.
 */
export const CHART_INTERVAL_OPTIONS: ChartIntervalOption[] =
  TIMEFRAME_OPTIONS.filter((opt) => opt.toolbarValue).map((opt) => ({
    value: opt.toolbarValue as string,
    label: opt.label,
    ariaLabel: opt.ariaLabel,
  }));

/** ChartIntervalToolbarComponent — public API. */
@Component({
  selector: 'app-chart-interval-toolbar',
  standalone: true,
  templateUrl: './chart-interval-toolbar.component.html',
  styleUrl: './chart-interval-toolbar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChartIntervalToolbarComponent {
  private readonly chartInterval = inject(ChartIntervalService);
  private readonly chartSelection = inject(ChartSelectionService);
  private readonly capabilities = inject(ChartIntervalCapabilitiesService);
  private readonly exchangeService = inject(ExchangeService);

  readonly interval = this.chartInterval.interval;

  readonly options = computed((): ChartIntervalToolbarOption[] => {
    const exchangeId =
      this.chartSelection.selection()?.exchangeId ??
      DEFAULT_DETAIL_SELECTION.exchangeId;
    void this.exchangeService.exchanges();
    return this.capabilities.toolbarOptionsForExchange(
      exchangeId,
      CHART_INTERVAL_OPTIONS,
    );
  });

  /** Selects . */
  select(option: ChartIntervalToolbarOption): void {
    if (option.disabled) return;
    this.chartInterval.setInterval(option.value);
  }
}
