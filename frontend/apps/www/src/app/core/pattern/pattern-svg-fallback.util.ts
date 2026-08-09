// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import type { PatternOverlayGeometry } from './pattern-overlay-geometry.util';
import {
  type HorizontalLabelPlan,
  type SvgBias,
} from './pattern-svg-builder.util';
import { type PlotRect } from './pattern-viewport-pixel.util';
import {
  appendBoundaryPatternOverlay,
  appendLevels,
  finalizePatternSvg,
} from './pattern-svg-shared.util';

/** Builds fallback svg. */
export function buildFallbackSvg(
  pattern: DetectedPattern,
  viewport: ChartViewport,
  plotRect: PlotRect,
  width: number,
  height: number,
  candles: OhlcCandle[],
  bias: SvgBias,
  skipTitle = false,
  legendBelowImage = false,
  overlayGeometry?: PatternOverlayGeometry | null,
): string {
  const geometry: string[] = [];
  const floatingLabels: string[] = [];
  const levelLabels: HorizontalLabelPlan[] = [];
  appendBoundaryPatternOverlay(
    geometry,
    floatingLabels,
    pattern,
    viewport,
    plotRect,
    candles,
    bias,
    false,
    overlayGeometry,
  );
  appendLevels(geometry, levelLabels, pattern, viewport, plotRect, width);
  return finalizePatternSvg(
    geometry,
    levelLabels,
    floatingLabels,
    pattern,
    bias,
    width,
    height,
    plotRect,
    skipTitle,
    legendBelowImage,
  );
}
