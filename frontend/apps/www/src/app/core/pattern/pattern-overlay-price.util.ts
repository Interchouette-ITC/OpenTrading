// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { ChartViewport } from '../types/chart-viewport.types';

export const OVERLAY_PRICE_BAND_MIN_FACTOR = 0.95;
export const OVERLAY_PRICE_BAND_MAX_FACTOR = 1.05;

/** Maps off-scale overlay prices into the visible band when viewport metadata exists. */
export function alignOverlayPriceToViewport(
  price: number | null,
  viewport: ChartViewport | null | undefined,
): number | null {
  if (price == null) {
    return null;
  }
  const low = viewport?.price_low;
  const high = viewport?.price_high;
  if (low == null || high == null) {
    return price;
  }
  const min = Math.min(low, high);
  const max = Math.max(low, high);
  const inBand =
    price >= min * OVERLAY_PRICE_BAND_MIN_FACTOR &&
    price <= max * OVERLAY_PRICE_BAND_MAX_FACTOR;
  if (inBand) {
    return price;
  }
  if (price > max) {
    return max;
  }
  if (price < min) {
    return min;
  }
  return price;
}
