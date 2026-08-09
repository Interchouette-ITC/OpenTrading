// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Component, input, ChangeDetectionStrategy } from '@angular/core';
import type { CenterChartType } from '../../core/types/center-chart.types';

/** SectionChartLegendComponent — public API. */
@Component({
  selector: 'app-section-chart-legend',
  standalone: true,
  templateUrl: './section-chart-legend.component.html',
  styleUrl: './section-chart-legend.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionChartLegendComponent {
  readonly chartType = input.required<CenterChartType>();

  protected chartTypeDescription(type: CenterChartType): string {
    if (type === 'atr') return 'Average True Range (volatility)';
    if (type === 'cmf') return 'Chaikin Money Flow (money flow)';
    if (type === 'vwap') return 'Volume Weighted Average Price';
    if (type === 'eom') return 'Ease of Movement';
    return '';
  }

  protected chartTypeTitle(type: CenterChartType): string {
    if (type === 'atr')
      return 'Average True Range: measures volatility by price swing size. Higher means more volatility; lower means calmer markets.';
    if (type === 'cmf')
      return 'Chaikin Money Flow: volume-weighted buying vs selling pressure. Positive suggests accumulation; negative suggests distribution.';
    if (type === 'vwap')
      return 'Volume Weighted Average Price: volume-weighted average price. Price above suggests strength; below suggests weakness.';
    if (type === 'eom')
      return 'Ease of Movement: how easily price moves on volume. Rising suggests price advancing easily; falling suggests the opposite.';
    return '';
  }
}
