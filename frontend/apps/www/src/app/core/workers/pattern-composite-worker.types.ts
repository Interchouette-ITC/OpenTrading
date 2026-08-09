// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import type { PatternOverlayGeometry } from '../pattern/pattern-overlay-geometry.util';
import type { PlotRect } from '../pattern/pattern-viewport-pixel.util';
import type {
  PatternBadgeLayout,
  PatternScreenshotBadge,
} from '../pattern/pattern-screenshot-badge.util';

export interface BuildHybridSvgWorkerInput {
  type: 'buildHybridSvg';
  requestId: number;
  baseBuffer: ArrayBuffer;
  pattern: DetectedPattern;
  viewport: ChartViewport;
  candles: OhlcCandle[];
  plotRect: PlotRect;
  overlayGeometry: PatternOverlayGeometry;
  width: number;
  height: number;
  skipTitle: boolean;
  legendItemCount: number;
}

export interface CompositeBadgeWorkerInput {
  type: 'compositeBadge';
  requestId: number;
  bitmap: ImageBitmap;
  layout: PatternBadgeLayout;
}

export type PatternCompositeWorkerInput =
  | BuildHybridSvgWorkerInput
  | (Omit<CompositeBadgeWorkerInput, 'bitmap'> & {
      bitmap: ImageBitmap;
      badge: PatternScreenshotBadge;
      layout: PatternBadgeLayout;
    });

export interface BuildHybridSvgWorkerResult {
  ok: true;
  svgMarkup: string;
  width: number;
  height: number;
  legendBandHeight: number;
}

export interface CompositeBadgeWorkerResult {
  ok: true;
  pngBuffer: ArrayBuffer;
}

export interface PatternCompositeWorkerError {
  ok: false;
  reason: string;
}

export type PatternCompositeWorkerResult =
  | BuildHybridSvgWorkerResult
  | CompositeBadgeWorkerResult
  | PatternCompositeWorkerError;

export interface PatternCompositeWorkerResponse {
  requestId: number;
  result: PatternCompositeWorkerResult;
}
