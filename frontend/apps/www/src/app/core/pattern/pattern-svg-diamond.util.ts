// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import type { PatternOverlayGeometry } from './pattern-overlay-geometry.util';
import {
  biasColor,
  diagonalLine,
  safeZonePolygon,
  type HorizontalLabelPlan,
  type SvgBias,
} from './pattern-svg-builder.util';
import {
  patternLineEndpointToPixel,
  type PlotRect,
} from './pattern-viewport-pixel.util';
import {
  appendBoundaryPatternOverlay,
  appendLevels,
  finalizePatternSvg,
} from './pattern-svg-shared.util';

/** Builds diamond svg. */
export function buildDiamondSvg(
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
  const levelLabels: HorizontalLabelPlan[] = [];
  const vertices = (pattern.lines ?? [])
    .flatMap((line) => {
      const pts = [];
      if (line.fromTime != null && line.fromPrice != null) {
        pts.push(
          patternLineEndpointToPixel(
            line.fromTime,
            line.fromPrice,
            candles,
            viewport,
            plotRect,
          ),
        );
      }
      if (line.toTime != null && line.toPrice != null) {
        pts.push(
          patternLineEndpointToPixel(
            line.toTime,
            line.toPrice,
            candles,
            viewport,
            plotRect,
          ),
        );
      }
      return pts;
    })
    .slice(0, 4);
  if (vertices.length >= 4) {
    const zone = safeZonePolygon(vertices, bias, plotRect, 0.16);
    if (zone) {
      geometry.push(zone);
    }
    for (let i = 0; i < vertices.length; i += 1) {
      const from = vertices[i];
      const to = vertices[(i + 1) % vertices.length];
      geometry.push(
        diagonalLine(from, to, { color: biasColor(bias), width: 2.5 }),
      );
    }
  }
  appendBoundaryPatternOverlay(
    geometry,
    [],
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
    [],
    pattern,
    bias,
    width,
    height,
    plotRect,
    skipTitle,
    legendBelowImage,
  );
}
