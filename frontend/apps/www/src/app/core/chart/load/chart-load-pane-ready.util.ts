// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi } from 'lightweight-charts';
import { chartContainerHasLayout } from './chart-container-ready.util';

export type PaneReadyBlockReason = 'container_zero_size' | 'no_logical_range';

/** Returns why pane_ready should wait, or null when the pane may signal ready. */
export function paneReadyBlockedReason(
  container: HTMLElement | null,
  chart: IChartApi | null,
): PaneReadyBlockReason | null {
  if (!container || !chartContainerHasLayout(container)) {
    return 'container_zero_size';
  }
  const logicalRange = chart?.timeScale()?.getVisibleLogicalRange() ?? null;
  if (
    logicalRange == null ||
    !Number.isFinite(logicalRange.from) ||
    !Number.isFinite(logicalRange.to)
  ) {
    return 'no_logical_range';
  }
  return null;
}
