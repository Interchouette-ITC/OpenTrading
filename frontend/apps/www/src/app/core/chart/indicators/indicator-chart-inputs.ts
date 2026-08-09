// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../load/chart.service';

/** Shared inputs for indicator pane init/update. */
export interface IndicatorChartInputsBase {
  symbol: string;
  exchangeId: number;
  candles: OhlcCandle[];
  loading: boolean;
  sectionId: string | null;
  autoFitOnInit: boolean;
  showTimeAxis: boolean;
  /** Optional for MACD (periods depend on interval). */
  interval?: string;
}
