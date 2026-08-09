// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import {
  PATTERN_INVALIDATION_COLOR,
  PATTERN_LEVEL_COLOR,
  PATTERN_TARGET_COLOR,
} from '../constants/colors';
import {
  lineLabelHintsLower,
  lineLabelHintsUpper,
} from './pattern-boundary-lines.util';
import { findPatternLevelByNeedles } from './pattern-exit-point.util';
import type { PatternExitPoint } from './pattern-line-geometry.util';
import { collectRichLevelDraws } from './pattern-level-overlay.util';
import type { PatternBarViewport } from './pattern-chart-time.util';
import {
  resolvePatternOverlayGeometry,
  type PatternOverlayGeometry,
} from './pattern-overlay-geometry.util';
import {
  biasColor,
  defaultLegendItems,
  diagonalLine,
  exitPointMarker,
  horizontalLabelChip,
  horizontalRule,
  labelBox,
  layoutLeftLabelChips,
  legendBox,
  legendBoxBelowChart,
  measuredProjectionPath,
  titleBanner,
  type HorizontalLabelPlan,
  type SvgBias,
} from './pattern-svg-builder.util';
import {
  barIndexToX,
  barPriceToPixel,
  patternLineEndpointToPixel,
  priceToY,
  type PlotRect,
} from './pattern-viewport-pixel.util';
import { alignOverlayPriceToViewport } from './pattern-overlay-price.util';

export const EXIT_PROJECTION_BARS_PAST = 10;
export const ZONE_OPACITY_REVERSAL_BEARISH = 0.18;
export const ZONE_OPACITY_REVERSAL_BULLISH = 0.2;
export const ZONE_OPACITY_FALLBACK = 0.15;

/** Converts to bar viewport. */
export function toBarViewport(viewport: ChartViewport): PatternBarViewport {
  return {
    barOffset: viewport.bar_offset,
    barCount: viewport.bar_count,
    lastCandleIndex: viewport.last_candle_index,
  };
}

/** Vision bar index. */
export function visionBarIndex(
  absoluteBarIndex: number,
  viewport: ChartViewport,
): number {
  return absoluteBarIndex - (viewport.bar_offset ?? 0);
}

/** Shape lines from pattern. */
export function shapeLinesFromPattern(
  pattern: DetectedPattern,
): PatternTrendlineOverlay[] {
  if (!pattern.lines?.length) return [];
  const out: PatternTrendlineOverlay[] = [];
  for (const line of pattern.lines) {
    const fromTime = line.fromTime;
    const fromPrice = line.fromPrice;
    const toTime = line.toTime;
    const toPrice = line.toPrice;
    if (
      fromTime == null ||
      fromPrice == null ||
      toTime == null ||
      toPrice == null
    ) {
      continue;
    }
    out.push({
      fromTime,
      fromPrice,
      toTime,
      toPrice,
      label: line.label,
    });
  }
  return out;
}

/** Overlay for rich svg. */
export function overlayForRichSvg(
  pattern: DetectedPattern,
  candles: OhlcCandle[],
  viewport: ChartViewport,
  cached?: PatternOverlayGeometry | null,
): PatternOverlayGeometry {
  if (cached != null) {
    return cached;
  }
  const barViewport = toBarViewport(viewport);
  return resolvePatternOverlayGeometry({
    pattern,
    rawTrendlines: shapeLinesFromPattern(pattern),
    candles,
    viewport: barViewport,
    priceLow: viewport.price_low,
    priceHigh: viewport.price_high,
  });
}

/** Neckline price. */
export function necklinePrice(pattern: DetectedPattern): number | null {
  return findPatternLevelByNeedles(pattern, ['neckline']);
}

/** Append levels. */
export function appendLevels(
  geometry: string[],
  levelLabels: HorizontalLabelPlan[],
  pattern: DetectedPattern,
  viewport: ChartViewport,
  plotRect: PlotRect,
  width: number,
): void {
  for (const level of collectRichLevelDraws(pattern)) {
    const alignedPrice = alignOverlayPriceToViewport(level.price, viewport);
    if (alignedPrice == null) {
      continue;
    }
    const y = priceToY(alignedPrice, viewport, plotRect);
    if (level.kind === 'target') {
      const style = {
        color: PATTERN_TARGET_COLOR,
        dash: '8 5',
        width: 1.5,
      };
      geometry.push(horizontalRule(y, width, style));
      levelLabels.push({ anchorY: y, label: level.label, color: style.color });
      continue;
    }
    if (level.kind === 'invalidation') {
      const style = {
        color: PATTERN_INVALIDATION_COLOR,
        dash: '8 5',
        width: 1.5,
      };
      geometry.push(horizontalRule(y, width, style));
      levelLabels.push({ anchorY: y, label: level.label, color: style.color });
      continue;
    }
    const style = { color: PATTERN_LEVEL_COLOR, width: 2 };
    geometry.push(horizontalRule(y, width, style));
    levelLabels.push({ anchorY: y, label: level.label, color: style.color });
  }
}

/** Finalize pattern svg. */
export function finalizePatternSvg(
  geometry: string[],
  levelLabels: HorizontalLabelPlan[],
  floatingLabels: string[],
  pattern: DetectedPattern,
  bias: SvgBias,
  width: number,
  height: number,
  plotRect: PlotRect,
  skipTitle = false,
  legendBelowImage = false,
): string {
  const laidOut = layoutLeftLabelChips(levelLabels);
  const levelChips = laidOut.map((chip) =>
    horizontalLabelChip(chip.chipY, chip.label, chip.color, chip.chipX),
  );
  const chrome: string[] = [];
  if (!skipTitle) {
    chrome.push(titleBanner(pattern.name, bias, width));
  }
  if (legendBelowImage) {
    chrome.push(legendBoxBelowChart(defaultLegendItems(bias), height));
  } else {
    chrome.push(legendBox(defaultLegendItems(bias), plotRect, height));
  }
  return [...geometry, ...floatingLabels, ...levelChips, ...chrome].join('\n');
}

function boundaryLineLabel(line: PatternTrendlineOverlay): string {
  if (lineLabelHintsUpper(line.label)) {
    return 'Upper trendline';
  }
  if (lineLabelHintsLower(line.label)) {
    return 'Lower trendline';
  }
  return line.label?.trim() || 'Trendline';
}

/** Resolves exit projection end vision bar. */
export function resolveExitProjectionEndVisionBar(
  viewport: ChartViewport,
  exitVisionBar: number,
): number {
  const lastVision =
    viewport.last_candle_index ?? Math.max(0, (viewport.bar_count ?? 1) - 1);
  return Math.min(lastVision, exitVisionBar + EXIT_PROJECTION_BARS_PAST);
}

/** Append exit projection. */
export function appendExitProjection(
  geometry: string[],
  pattern: DetectedPattern,
  exitPoint: PatternExitPoint,
  viewport: ChartViewport,
  plotRect: PlotRect,
  bias: SvgBias,
): void {
  const exitVisionBar = visionBarIndex(exitPoint.barIndex, viewport);
  const exitPt = barPriceToPixel(
    exitVisionBar,
    exitPoint.price,
    viewport,
    plotRect,
  );
  geometry.push(exitPointMarker(exitPt, bias));
  const rawTarget = pattern.targets?.[0];
  if (rawTarget == null || !Number.isFinite(rawTarget)) {
    return;
  }
  const target = alignOverlayPriceToViewport(rawTarget, viewport);
  if (target == null) {
    return;
  }
  const targetY = priceToY(target, viewport, plotRect);
  const endX = barIndexToX(
    resolveExitProjectionEndVisionBar(viewport, exitVisionBar),
    viewport,
    plotRect,
  );
  const patternHeight = Math.abs(targetY - exitPt.y);
  geometry.push(
    measuredProjectionPath(exitPt, targetY, endX, patternHeight, bias),
  );
}

/** Draws paintable boundaries. */
export function drawPaintableBoundaries(
  geometry: string[],
  floatingLabels: string[],
  lines: PatternTrendlineOverlay[],
  candles: OhlcCandle[],
  viewport: ChartViewport,
  plotRect: PlotRect,
  bias: SvgBias,
  withLabels: boolean,
): void {
  const channelStyle = {
    color: biasColor(bias),
    width: 2,
    glow: false as const,
  };
  for (const line of lines) {
    const from = patternLineEndpointToPixel(
      line.fromTime,
      line.fromPrice,
      candles,
      viewport,
      plotRect,
    );
    const to = patternLineEndpointToPixel(
      line.toTime,
      line.toPrice,
      candles,
      viewport,
      plotRect,
    );
    geometry.push(diagonalLine(from, to, channelStyle));
    if (withLabels) {
      const mid = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
      floatingLabels.push(labelBox(boundaryLineLabel(line), mid, bias));
    }
  }
}

/** Append boundary pattern overlay. */
export function appendBoundaryPatternOverlay(
  geometry: string[],
  floatingLabels: string[],
  pattern: DetectedPattern,
  viewport: ChartViewport,
  plotRect: PlotRect,
  candles: OhlcCandle[],
  bias: SvgBias,
  withLabels: boolean,
  overlayGeometry?: PatternOverlayGeometry | null,
): PatternExitPoint | null {
  const overlay = overlayForRichSvg(
    pattern,
    candles,
    viewport,
    overlayGeometry,
  );
  drawPaintableBoundaries(
    geometry,
    floatingLabels,
    overlay.paintableTrendlines,
    candles,
    viewport,
    plotRect,
    bias,
    withLabels,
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
  return overlay.exitPoint;
}
