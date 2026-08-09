// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { UTCTimestamp } from 'lightweight-charts';
import type { OhlcCandle } from '../load/chart.service';
import type { PriceCandleMode } from '../../types/center-chart.types';
import type {
  PatternBarViewport,
  PatternTimeSpan,
} from '../../pattern/pattern-chart-time.util';

export interface PriceChartInputs {
  symbol: string;
  exchangeId: number;
  interval: string;
  candles: OhlcCandle[];
  lastPrice: number | null | undefined;
  bidPrice: number | null | undefined;
  askPrice: number | null | undefined;
  loading: boolean;
  candleMode: PriceCandleMode;
  showMa: boolean;
  sectionId: string | null;
  autoFitOnInit: boolean;
  showTimeAxis: boolean;
  /** When true, this pane owns `window.__ot` price probes. */
  useStoredCandleMode?: boolean;
}

export interface PatternTrendlinePaintOptions {
  patternSpan?: PatternTimeSpan;
  viewport?: PatternBarViewport;
  bias?: string;
  exitPoint?: { time: UTCTimestamp; price: number } | null;
}
