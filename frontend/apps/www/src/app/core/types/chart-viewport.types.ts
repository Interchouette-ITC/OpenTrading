// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Visible chart window metadata sent with pattern-reco LLM requests. */
export interface ChartViewport {
  bar_offset: number;
  /** Visible logical bars in the screenshot, including future whitespace. */
  bar_count: number;
  /** Vision index of the last candle with OHLC data (0..bar_count-1). */
  last_candle_index?: number;
  price_low?: number;
  price_high?: number;
}
