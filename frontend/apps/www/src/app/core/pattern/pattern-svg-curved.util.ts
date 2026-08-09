// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import type { PatternOverlayGeometry } from './pattern-overlay-geometry.util';
import {
  biasColor,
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
  ZONE_OPACITY_FALLBACK,
} from './pattern-svg-shared.util';

/** Builds curved svg. */
export function buildCurvedSvg(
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
  const points = (pattern.lines ?? [])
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
    .filter((p, index, arr) => {
      const key = `${p.x}:${p.y}`;
      return arr.findIndex((q) => `${q.x}:${q.y}` === key) === index;
    });
  if (points.length >= 3) {
    const zone = safeZonePolygon(points, bias, plotRect, ZONE_OPACITY_FALLBACK);
    if (zone) {
      geometry.push(zone);
    }
    const path = points.map((p) => `${p.x},${p.y}`).join(' ');
    geometry.push(
      `<polyline points="${path}" fill="none" stroke="${biasColor(bias)}" stroke-width="2.5"/>`,
    );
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
