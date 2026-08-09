// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Builds a unique time-scale sync id for a chart pane within a section. */
export function chartSyncId(sectionId: string, pane: string): string {
  return `${sectionId}::${pane}`;
}

/** Sync id for the price chart pane in a section. */
export function priceChartSyncId(sectionId: string): string {
  return chartSyncId(sectionId, 'price');
}
