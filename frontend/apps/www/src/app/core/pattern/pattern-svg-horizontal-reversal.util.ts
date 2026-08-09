// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import { resolveReversalPeakSwings } from './pattern-family.util';
import { patternZoneFloorPrice } from './pattern-exit-point.util';
import type { PatternOverlayGeometry } from './pattern-overlay-geometry.util';
import {
  safeZonePolygon,
  zonePolygon,
  type HorizontalLabelPlan,
  type SvgBias,
} from './pattern-svg-builder.util';
import {
  barIndexToX,
  barPriceToPixel,
  priceToY,
  type PlotRect,
} from './pattern-viewport-pixel.util';
import {
  appendExitProjection,
  appendLevels,
  drawPaintableBoundaries,
  finalizePatternSvg,
  overlayForRichSvg,
  toBarViewport,
  visionBarIndex,
  ZONE_OPACITY_REVERSAL_BEARISH,
  ZONE_OPACITY_REVERSAL_BULLISH,
} from './pattern-svg-shared.util';

/** Builds horizontal reversal svg. */
export function buildHorizontalReversalSvg(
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
  const reversalSwings = resolveReversalPeakSwings(
    pattern,
    candles,
    barViewport,
  );
  const sortedSwings = [...reversalSwings].sort(
    (a, b) => a.barIndex - b.barIndex,
  );
  const bearish = (pattern.id ?? '').toLowerCase().includes('top');
  const zoneFloor = patternZoneFloorPrice(pattern);
  if (zoneFloor != null && sortedSwings.length >= 2) {
    const structureY = priceToY(zoneFloor, viewport, plotRect);
    const toSwingPt = (swing: (typeof sortedSwings)[number]) =>
      barPriceToPixel(
        visionBarIndex(swing.barIndex, viewport),
        swing.price,
        viewport,
        plotRect,
      );
    const toNeckPt = (barIndex: number) => ({
      x: barIndexToX(visionBarIndex(barIndex, viewport), viewport, plotRect),
      y: structureY,
    });
    if (sortedSwings.length === 2) {
      const leftSwing = sortedSwings[0];
      const rightSwing = sortedSwings[1];
      const midBar = Math.round((leftSwing.barIndex + rightSwing.barIndex) / 2);
      const peakZones = [
        [toNeckPt(leftSwing.barIndex), toSwingPt(leftSwing), toNeckPt(midBar)],
        [
          toNeckPt(midBar),
          toSwingPt(rightSwing),
          toNeckPt(rightSwing.barIndex),
        ],
      ];
      for (const points of peakZones) {
        const zone = safeZonePolygon(
          points,
          bias,
          plotRect,
          bearish
            ? ZONE_OPACITY_REVERSAL_BEARISH
            : ZONE_OPACITY_REVERSAL_BULLISH,
        );
        if (zone) {
          geometry.push(zone);
        }
      }
    } else {
      const leftSwing = sortedSwings[0];
      const rightSwing = sortedSwings[sortedSwings.length - 1];
      const leftBar = visionBarIndex(leftSwing.barIndex, viewport);
      const rightBar = visionBarIndex(rightSwing.barIndex, viewport);
      if (rightBar > leftBar) {
        const zonePoints = [
          toSwingPt(leftSwing),
          toSwingPt(rightSwing),
          toNeckPt(rightSwing.barIndex),
          toNeckPt(leftSwing.barIndex),
        ];
        const zone = zonePolygon(
          zonePoints,
          bias,
          bearish
            ? ZONE_OPACITY_REVERSAL_BEARISH
            : ZONE_OPACITY_REVERSAL_BULLISH,
        );
        if (zone) {
          geometry.push(zone);
        }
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
    false,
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
