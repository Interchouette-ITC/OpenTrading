// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { IChartApi } from 'lightweight-charts';

/** Maps LW Charts native crosshair plot X to stack-container local X. */
export function mapNativeCrosshairXToStack(
  pointX: number,
  plotWidth: number,
  chartRectLeft: number,
  stackRectLeft: number,
): number | null {
  if (plotWidth <= 0 || pointX < 0 || pointX >= plotWidth) {
    return null;
  }
  return chartRectLeft - stackRectLeft + pointX;
}

/** Resolves stack crosshair X from clientX using the same bar snap as LW Charts. */
export function resolveStackCrosshairXFromClient(
  clientX: number,
  stackContainer: HTMLElement,
  chart: IChartApi,
  chartContainer: HTMLElement,
): number | null {
  const stackRect = stackContainer.getBoundingClientRect();
  const chartRect = chartContainer.getBoundingClientRect();
  const localX = clientX - chartRect.left;
  const timeScale = chart.timeScale();
  const plotWidth = timeScale.width();
  if (plotWidth <= 0 || localX < 0 || localX >= plotWidth) {
    return null;
  }
  const time = timeScale.coordinateToTime(localX);
  if (time === null) {
    return null;
  }
  const snappedX = timeScale.timeToCoordinate(time);
  if (snappedX === null) {
    return null;
  }
  return mapNativeCrosshairXToStack(
    snappedX,
    plotWidth,
    chartRect.left,
    stackRect.left,
  );
}
