// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type {
  DetectedPattern,
  PatternLine,
} from '../ai/llm-chat.service';
import type { PatternTrendlineOverlay } from './pattern-recognition.service';
import type { PatternBarViewport } from './pattern-chart-time.util';
import {
  filterDrawableBoundaryTrendlines,
  resolvePatternFamily,
  type PatternFamily,
} from './pattern-family.util';
import {
  computeBoundaryExitPoint,
  extendTrendlinesToExitBar,
  normalizeExitToLastCandle,
  refinePatternShapeLines,
  refitChannelBoundaryLines,
  snapPatternShapeLines,
  type PatternExitPoint,
} from './pattern-line-geometry.util';
import {
  collectPatternLevelPrices,
  patternPriceMatchesReference,
} from './pattern-level-overlay.util';
import {
  computeReversalExitPoint,
  patternExitStructurePrice,
} from './pattern-exit-point.util';
import { resolvePatternBarIndex } from './pattern-chart-time.util';
import {
  channelLinesNeedCandleAnchor,
  clampTrendlineVisionEndpoints,
  resolveActionVisionBarSpan,
  resolveLastCandleAbsoluteIndex,
  resolveLastCandleVisionIndex,
} from './pattern-viewport-bars.util';
import type { PatternCaptureSnapshot } from './pattern-capture-snapshot.util';
import { visionBarViewport } from './pattern-capture-snapshot.util';

/** Builds trendline overlays from pattern line definitions. */
export function shapeLinesFromDetectedPattern(
  pattern: DetectedPattern,
): PatternTrendlineOverlay[] {
  if (!pattern.lines?.length) {
    return [];
  }
  const out: PatternTrendlineOverlay[] = [];
  for (const line of pattern.lines) {
    const segment = lineToTrendlineOverlay(line);
    if (segment) {
      out.push(segment);
    }
  }
  return out;
}

function lineToTrendlineOverlay(
  line: PatternLine,
): PatternTrendlineOverlay | null {
  const { fromTime, fromPrice, toTime, toPrice } = line;
  if (
    fromTime == null ||
    fromPrice == null ||
    toTime == null ||
    toPrice == null
  ) {
    return null;
  }
  return {
    fromTime,
    fromPrice,
    toTime,
    toPrice,
    label: line.label,
  };
}

/** Resolves overlay geometry using a frozen send-time vision snapshot. */
export function resolvePatternOverlayGeometryForSnapshot(
  pattern: DetectedPattern,
  snapshot: PatternCaptureSnapshot,
): PatternOverlayGeometry {
  const viewport = visionBarViewport(snapshot.viewport);
  return resolvePatternOverlayGeometry({
    pattern,
    rawTrendlines: shapeLinesFromDetectedPattern(pattern),
    candles: snapshot.candles,
    viewport,
    priceLow: snapshot.viewport.price_low,
    priceHigh: snapshot.viewport.price_high,
  });
}

function anchorTrendlinesToCandles(
  lines: PatternTrendlineOverlay[],
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): PatternTrendlineOverlay[] {
  if (lines.length === 0 || candles.length === 0) {
    return lines;
  }
  const lastCandleVision = resolveLastCandleVisionIndex(candles, viewport);
  const actionVision = resolveActionVisionBarSpan(candles, viewport);
  let anchored = lines;
  if (channelLinesNeedCandleAnchor(lines, lastCandleVision, actionVision)) {
    anchored = refitChannelBoundaryLines(
      lines,
      candles,
      viewport,
      actionVision,
    );
  }
  return anchored.map((line) =>
    clampTrendlineVisionEndpoints(line, lastCandleVision),
  );
}

export interface PatternOverlayGeometryInput {
  pattern: DetectedPattern;
  rawTrendlines: PatternTrendlineOverlay[];
  candles: OhlcCandle[];
  viewport?: PatternBarViewport;
  priceLow?: number;
  priceHigh?: number;
}

export interface PatternOverlayGeometry {
  family: PatternFamily;
  snappedTrendlines: PatternTrendlineOverlay[];
  paintableTrendlines: PatternTrendlineOverlay[];
  exitPoint: PatternExitPoint | null;
}

function usesStructureExit(family: PatternFamily): boolean {
  return family === 'horizontal_reversal' || family === 'hs_family';
}

function usesBoundaryExit(family: PatternFamily): boolean {
  return !usesStructureExit(family);
}

function resolveStructureExitPoint(
  pattern: DetectedPattern,
  family: PatternFamily,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): PatternExitPoint | null {
  const structureLevel = patternExitStructurePrice(pattern);
  if (structureLevel == null || candles.length === 0) {
    return null;
  }
  const id = (pattern.id ?? '').toLowerCase();
  if (family === 'horizontal_reversal') {
    const bearish = id.includes('top');
    return computeReversalExitPoint(
      structureLevel,
      candles,
      bearish,
      pattern.end_time,
      viewport,
      pattern.breakout_direction,
    );
  }
  const bearishReversal = !id.includes('inverse');
  return computeReversalExitPoint(
    structureLevel,
    candles,
    bearishReversal,
    pattern.end_time,
    viewport,
    pattern.breakout_direction,
  );
}

function isStructureNecklineLine(
  line: PatternTrendlineOverlay,
  structurePrice: number | null,
): boolean {
  const label = (line.label ?? '').toLowerCase();
  if (label.includes('neckline')) {
    return true;
  }
  if (structurePrice == null) {
    return false;
  }
  const priceSpan = Math.max(
    Math.abs(line.fromPrice),
    Math.abs(line.toPrice),
    1,
  );
  const isFlat = Math.abs(line.fromPrice - line.toPrice) / priceSpan < 0.0005;
  if (!isFlat) {
    return false;
  }
  const avgPrice = (line.fromPrice + line.toPrice) / 2;
  return patternPriceMatchesReference(avgPrice, [structurePrice]);
}

function resolveStructureNecklineTrendlines(
  pattern: DetectedPattern,
  snapped: PatternTrendlineOverlay[],
  exitBar: number,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): PatternTrendlineOverlay[] {
  const structurePrice = patternExitStructurePrice(pattern);
  let necklineLines = snapped.filter((line) =>
    isStructureNecklineLine(line, structurePrice),
  );
  if (necklineLines.length === 0 && structurePrice != null) {
    const fromBar =
      pattern.start_time != null
        ? resolvePatternBarIndex(pattern.start_time, candles, viewport)
        : 0;
    const offset = viewport?.barOffset ?? 0;
    necklineLines = [
      {
        fromTime: fromBar - offset,
        fromPrice: structurePrice,
        toTime: exitBar - offset,
        toPrice: structurePrice,
        label: 'neckline',
      },
    ];
  }
  return extendTrendlinesToExitBar(necklineLines, exitBar, candles, viewport);
}

function filterPaintableTrendlines(
  family: PatternFamily,
  lines: PatternTrendlineOverlay[],
  levelPrices: number[],
  pattern: DetectedPattern,
  exitBar: number | undefined,
  candles: OhlcCandle[],
  viewport?: PatternBarViewport,
): PatternTrendlineOverlay[] {
  if (usesStructureExit(family)) {
    if (exitBar == null) {
      return [];
    }
    return resolveStructureNecklineTrendlines(
      pattern,
      lines,
      exitBar,
      candles,
      viewport,
    );
  }
  return filterDrawableBoundaryTrendlines(lines, levelPrices);
}

/**
 * Single overlay geometry path for live chart and rich SVG.
 * Trendlines extend to the exit bar; exit sits on the breakout boundary.
 */
export function resolvePatternOverlayGeometry(
  input: PatternOverlayGeometryInput,
): PatternOverlayGeometry {
  const { pattern, rawTrendlines, candles, viewport, priceLow, priceHigh } =
    input;
  const family = resolvePatternFamily(pattern.id);
  const levelPrices = collectPatternLevelPrices(pattern);
  const lastCandleVision = resolveLastCandleVisionIndex(candles, viewport);
  const actionVision = resolveActionVisionBarSpan(candles, viewport);
  let seedLines = rawTrendlines;
  if (
    channelLinesNeedCandleAnchor(rawTrendlines, lastCandleVision, actionVision)
  ) {
    seedLines = refitChannelBoundaryLines(
      rawTrendlines,
      candles,
      viewport,
      actionVision,
    );
  }
  const refined = refinePatternShapeLines(seedLines, candles, viewport);
  const snapped = anchorTrendlinesToCandles(
    refitChannelBoundaryLines(
      snapPatternShapeLines(refined, candles, viewport, priceLow, priceHigh),
      candles,
      viewport,
    ),
    candles,
    viewport,
  );

  const lastCandleAbs = resolveLastCandleAbsoluteIndex(candles, viewport);

  let exitPoint: PatternExitPoint | null = null;
  if (usesStructureExit(family)) {
    exitPoint = resolveStructureExitPoint(pattern, family, candles, viewport);
  } else if (snapped.length > 0 && candles.length > 0) {
    exitPoint = computeBoundaryExitPoint(
      snapped,
      candles,
      pattern.bias,
      pattern.start_time,
      pattern.end_time,
      viewport,
      pattern.breakout_direction,
    );
  }
  if (exitPoint != null && exitPoint.barIndex > lastCandleAbs) {
    exitPoint = { ...exitPoint, barIndex: lastCandleAbs };
  }
  exitPoint = normalizeExitToLastCandle(
    exitPoint,
    family,
    snapped,
    pattern,
    candles,
    viewport,
  );

  let paintableTrendlines = filterPaintableTrendlines(
    family,
    snapped,
    levelPrices,
    pattern,
    exitPoint?.barIndex,
    candles,
    viewport,
  );
  if (
    exitPoint != null &&
    paintableTrendlines.length > 0 &&
    usesBoundaryExit(family)
  ) {
    paintableTrendlines = extendTrendlinesToExitBar(
      paintableTrendlines,
      exitPoint.barIndex,
      candles,
      viewport,
    );
  }

  return {
    family,
    snappedTrendlines: snapped,
    paintableTrendlines,
    exitPoint,
  };
}

/** Bar index for channel zone fill end (extends to exit when present). */
export function resolveZoneEndBar(
  channelEnd: number | undefined,
  exitBar: number | undefined,
): number | null {
  if (channelEnd == null && exitBar == null) {
    return null;
  }
  if (channelEnd == null) {
    return exitBar ?? null;
  }
  if (exitBar == null) {
    return channelEnd;
  }
  return Math.max(channelEnd, exitBar);
}
