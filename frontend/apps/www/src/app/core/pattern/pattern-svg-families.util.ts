// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import {
  resolvePatternFamily,
  type PatternFamily,
} from './pattern-family.util';
import type { PatternOverlayGeometry } from './pattern-overlay-geometry.util';
import {
  biasFromString,
  wrapSvgDocument,
} from './pattern-svg-builder.util';
import { resolvePlotRect, type PlotRect } from './pattern-viewport-pixel.util';
import { buildCurvedSvg } from './pattern-svg-curved.util';
import { buildDiamondSvg } from './pattern-svg-diamond.util';
import { buildFallbackSvg } from './pattern-svg-fallback.util';
import { buildHsFamilySvg } from './pattern-svg-hs-family.util';
import { buildHorizontalReversalSvg } from './pattern-svg-horizontal-reversal.util';
import { buildTwoBoundarySvg } from './pattern-svg-two-boundary.util';

export interface PatternRichOverlayOptions {
  skipTitle?: boolean;
  legendBelowImage?: boolean;
  overlayGeometry?: PatternOverlayGeometry | null;
}

/** Builds overlay markup without an outer SVG document wrapper. */
export function buildFamilyOverlayBody(
  family: PatternFamily,
  pattern: DetectedPattern,
  viewport: ChartViewport,
  imageWidth: number,
  imageHeight: number,
  candles: OhlcCandle[],
  plotRectInput?: PlotRect | null,
  options?: PatternRichOverlayOptions,
): string {
  const plotRect = resolvePlotRect(imageWidth, imageHeight, plotRectInput);
  const bias = biasFromString(pattern.bias);
  const skipTitle = options?.skipTitle === true;
  const legendBelowImage = options?.legendBelowImage === true;
  const overlayGeometry = options?.overlayGeometry;
  switch (family) {
    case 'hs_family':
      return buildHsFamilySvg(
        pattern,
        viewport,
        plotRect,
        imageWidth,
        imageHeight,
        candles,
        bias,
        skipTitle,
        legendBelowImage,
        overlayGeometry,
      );
    case 'horizontal_reversal':
      return buildHorizontalReversalSvg(
        pattern,
        viewport,
        plotRect,
        imageWidth,
        imageHeight,
        candles,
        bias,
        skipTitle,
        legendBelowImage,
        overlayGeometry,
      );
    case 'curved':
      return buildCurvedSvg(
        pattern,
        viewport,
        plotRect,
        imageWidth,
        imageHeight,
        candles,
        bias,
        skipTitle,
        legendBelowImage,
        overlayGeometry,
      );
    case 'diamond':
      return buildDiamondSvg(
        pattern,
        viewport,
        plotRect,
        imageWidth,
        imageHeight,
        candles,
        bias,
        skipTitle,
        legendBelowImage,
        overlayGeometry,
      );
    case 'two_boundary':
      return buildTwoBoundarySvg(
        pattern,
        viewport,
        plotRect,
        imageWidth,
        imageHeight,
        candles,
        bias,
        skipTitle,
        legendBelowImage,
        overlayGeometry,
      );
    default:
      return buildFallbackSvg(
        pattern,
        viewport,
        plotRect,
        imageWidth,
        imageHeight,
        candles,
        bias,
        skipTitle,
        legendBelowImage,
        overlayGeometry,
      );
  }
}

/** Builds a full SVG annotation document for a pattern family. */
export function buildFamilySvg(
  family: PatternFamily,
  pattern: DetectedPattern,
  viewport: ChartViewport,
  imageWidth: number,
  imageHeight: number,
  candles: OhlcCandle[],
  plotRectInput?: PlotRect | null,
  skipTitle = false,
): string {
  const body = buildFamilyOverlayBody(
    family,
    pattern,
    viewport,
    imageWidth,
    imageHeight,
    candles,
    plotRectInput,
    { skipTitle },
  );
  return wrapSvgDocument(imageWidth, imageHeight, body);
}

/** Resolves family from pattern id and builds overlay markup for hybrid SVG. */
export function buildPatternRichOverlayBody(
  pattern: DetectedPattern,
  viewport: ChartViewport,
  imageWidth: number,
  imageHeight: number,
  candles: OhlcCandle[],
  plotRect?: PlotRect | null,
  options?: PatternRichOverlayOptions,
): string {
  const family = resolvePatternFamily(pattern.id);
  return buildFamilyOverlayBody(
    family,
    pattern,
    viewport,
    imageWidth,
    imageHeight,
    candles,
    plotRect,
    options,
  );
}

/** Builds overlay markup from pre-resolved geometry (live chart paint cache). */
export function buildPatternRichOverlayBodyFromGeometry(
  pattern: DetectedPattern,
  viewport: ChartViewport,
  imageWidth: number,
  imageHeight: number,
  candles: OhlcCandle[],
  plotRect: PlotRect,
  overlayGeometry: PatternOverlayGeometry,
  options?: Omit<PatternRichOverlayOptions, 'overlayGeometry'>,
): string {
  return buildPatternRichOverlayBody(
    pattern,
    viewport,
    imageWidth,
    imageHeight,
    candles,
    plotRect,
    { ...options, overlayGeometry },
  );
}

/** Resolves family from pattern id and builds SVG. */
export function buildPatternRichSvg(
  pattern: DetectedPattern,
  viewport: ChartViewport,
  imageWidth: number,
  imageHeight: number,
  candles: OhlcCandle[],
  plotRect?: PlotRect | null,
  skipTitle = false,
): string {
  const family = resolvePatternFamily(pattern.id);
  return buildFamilySvg(
    family,
    pattern,
    viewport,
    imageWidth,
    imageHeight,
    candles,
    plotRect,
    skipTitle,
  );
}
