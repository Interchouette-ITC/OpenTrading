// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import { isValidChannelPair } from './pattern-family.util';
import { classifyBoundaryLines } from './pattern-boundary-lines.util';
import type { PatternOverlayGeometry } from './pattern-overlay-geometry.util';
import { absoluteToVisionBarIndex } from './pattern-viewport-bars.util';
import {
  buildChannelZonePoints,
  resolveChannelBarSpan,
} from './pattern-zone-geometry.util';
import { resolveZoneEndBar } from './pattern-overlay-geometry.util';
import {
  safeZonePolygon,
  type HorizontalLabelPlan,
  type SvgBias,
} from './pattern-svg-builder.util';
import { type PlotRect } from './pattern-viewport-pixel.util';
import {
  appendExitProjection,
  appendLevels,
  drawPaintableBoundaries,
  finalizePatternSvg,
  overlayForRichSvg,
  toBarViewport,
  ZONE_OPACITY_REVERSAL_BEARISH,
} from './pattern-svg-shared.util';

/** Builds two boundary svg. */
export function buildTwoBoundarySvg(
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
  const barViewport = toBarViewport(viewport);
  const overlay = overlayForRichSvg(
    pattern,
    candles,
    viewport,
    overlayGeometry,
  );
  const { upper, lower } = classifyBoundaryLines(overlay.paintableTrendlines);
  if (upper.length > 0 && lower.length > 0) {
    const upperLine = upper[0];
    const lowerLine = lower[0];
    const channelSpan = resolveChannelBarSpan(
      pattern,
      candles,
      barViewport,
      upperLine,
      lowerLine,
    );
    const exitVisionBar =
      overlay.exitPoint != null
        ? absoluteToVisionBarIndex(overlay.exitPoint.barIndex, barViewport)
        : undefined;
    const zoneEndBar = resolveZoneEndBar(channelSpan?.end, exitVisionBar);
    if (
      channelSpan &&
      zoneEndBar != null &&
      isValidChannelPair(upperLine, lowerLine, channelSpan.start, zoneEndBar)
    ) {
      const channelPoints = buildChannelZonePoints(
        upperLine,
        lowerLine,
        channelSpan.start,
        zoneEndBar,
        viewport,
        plotRect,
      );
      const channelZone = safeZonePolygon(
        channelPoints,
        bias,
        plotRect,
        ZONE_OPACITY_REVERSAL_BEARISH,
      );
      if (channelZone) {
        geometry.push(channelZone);
      }
    }
  }
  drawPaintableBoundaries(
    geometry,
    floatingLabels,
    overlay.paintableTrendlines,
    candles,
    viewport,
    plotRect,
    bias,
    true,
  );
  if (overlay.exitPoint) {
    appendExitProjection(
      geometry,
      pattern,
      overlay.exitPoint,
      viewport,
      plotRect,
      bias,
    );
  }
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
