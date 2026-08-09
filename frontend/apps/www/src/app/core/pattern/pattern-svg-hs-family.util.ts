// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import { deriveFamilyPrimitives } from './pattern-family.util';
import type { PatternOverlayGeometry } from './pattern-overlay-geometry.util';
import {
  buildHsNecklineZoneTriangles,
  isHsHeadExtreme,
  resolveHsSwingsByRole,
} from './pattern-zone-geometry.util';
import {
  labelBox,
  safeZonePolygon,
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
  necklinePrice,
  overlayForRichSvg,
  toBarViewport,
  visionBarIndex,
  ZONE_OPACITY_REVERSAL_BEARISH,
} from './pattern-svg-shared.util';

/** Builds hs family svg. */
export function buildHsFamilySvg(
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
  const primitives = deriveFamilyPrimitives(
    pattern,
    'hs_family',
    candles,
    barViewport,
  );
  const neckline = necklinePrice(pattern);
  const swings = primitives.filter((p) => p.kind === 'swing_marker');
  const isInverse = (pattern.id ?? '').toLowerCase().includes('inverse');
  const roleSwings = resolveHsSwingsByRole(swings);
  if (roleSwings != null && neckline != null) {
    const [leftSwing, headSwing, rightSwing] = roleSwings;
    if (
      isHsHeadExtreme(
        leftSwing.price,
        headSwing.price,
        rightSwing.price,
        isInverse,
      )
    ) {
      const toSwingPixel = (barIndex: number, price: number) =>
        barPriceToPixel(
          visionBarIndex(barIndex, viewport),
          price,
          viewport,
          plotRect,
        );
      const neckY = priceToY(neckline, viewport, plotRect);
      const toNeckPixel = (barIndex: number) => ({
        x: barIndexToX(visionBarIndex(barIndex, viewport), viewport, plotRect),
        y: neckY,
      });
      const zones = buildHsNecklineZoneTriangles(
        leftSwing,
        headSwing,
        rightSwing,
        neckline,
        toSwingPixel,
        toNeckPixel,
      );
      for (const points of zones) {
        const zone = safeZonePolygon(
          points,
          bias,
          plotRect,
          ZONE_OPACITY_REVERSAL_BEARISH,
        );
        if (zone) {
          geometry.push(zone);
        }
      }
      const left = toSwingPixel(leftSwing.barIndex, leftSwing.price);
      const head = toSwingPixel(headSwing.barIndex, headSwing.price);
      const right = toSwingPixel(rightSwing.barIndex, rightSwing.price);
      floatingLabels.push(labelBox('Left shoulder', left, bias));
      floatingLabels.push(labelBox('Head', head, bias));
      floatingLabels.push(labelBox('Right shoulder', right, bias));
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
