// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Directive, input } from '@angular/core';
import type { CenterSectionChartInputSignals } from '../core/types/center-chart.types';
import type { OhlcCandle } from '../core/chart/load/chart.service';

/** Shared center-section chart input signal definitions used by indicator chart components. */
@Directive()
export abstract class BaseCenterSectionChartComponent implements CenterSectionChartInputSignals {
  readonly symbol = input.required<string>();
  readonly exchangeId = input.required<number>();
  readonly candles = input<OhlcCandle[]>([]);
  readonly loading = input<boolean>(false);
  readonly error = input<boolean>(false);
  readonly sectionId = input<string | null>(null);
  readonly autoFitOnInit = input<boolean>(false);
  readonly showTimeAxis = input<boolean>(true);
}
