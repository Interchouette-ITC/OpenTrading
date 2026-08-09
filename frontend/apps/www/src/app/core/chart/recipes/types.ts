// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Series that has priceScale().setVisibleRange; used as main series for Y-scale. */
export type MainSeriesLike = {
  priceScale(): { setVisibleRange(r: { from: number; to: number }): void };
};
