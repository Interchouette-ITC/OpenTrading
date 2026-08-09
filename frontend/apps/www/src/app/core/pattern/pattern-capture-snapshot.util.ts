// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { OhlcCandle } from '../chart/load/chart.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import type { PlotRect } from './pattern-viewport-pixel.util';
import type { PatternBarViewport } from './pattern-chart-time.util';

/** Frozen chart capture metadata for rich SVG compositing. */
export interface PatternCaptureSnapshot {
  blob: Blob;
  viewport: ChartViewport;
  plotRect: PlotRect;
  width: number;
  height: number;
  /** OHLC rows at send time; used for SVG bar/price mapping. */
  candles: OhlcCandle[];
}

const MIN_BASE_BLOB_BYTES = 5120;

/** Resolves PNG dimensions from a blob. */
export async function resolveBlobDimensions(
  blob: Blob,
): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(blob);
    const dims = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dims;
  }
  return new Promise((resolve, reject) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(blob);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('PNG dimension read failed'));
    };
    img.src = objectUrl;
  });
}

/** Returns false when a base PNG is too small or unreadable. */
export async function validatePatternBaseBlob(blob: Blob): Promise<boolean> {
  if (blob.size < MIN_BASE_BLOB_BYTES) {
    return false;
  }
  try {
    const dims = await resolveBlobDimensions(blob);
    return dims.width > 0 && dims.height > 0;
  } catch {
    return blob.size >= MIN_BASE_BLOB_BYTES;
  }
}

/** Estimates the time-scale band height below the main candle plot. */
export function timeScaleBandHeight(
  imageHeight: number,
  plotRect: PlotRect,
): number {
  const belowPlot = imageHeight - (plotRect.y + plotRect.height);
  if (belowPlot <= 0) {
    return Math.round(imageHeight * 0.08);
  }
  return Math.max(16, Math.min(belowPlot, Math.round(imageHeight * 0.12)));
}

/** Frozen send-time chart capture used as the rich export raster base. */
export type PatternVisionBase = PatternCaptureSnapshot;

/** Builds a snapshot from a captured PNG blob and frozen layout metadata. */
export function buildPatternCaptureSnapshot(
  blob: Blob,
  viewport: ChartViewport,
  plotRect: PlotRect,
  width: number,
  height: number,
  candles: OhlcCandle[],
): PatternCaptureSnapshot {
  return { blob, viewport, plotRect, width, height, candles };
}

/** Maps a frozen chart viewport to bar-index resolution inputs. */
export function visionBarViewport(viewport: ChartViewport): PatternBarViewport {
  return {
    barOffset: viewport.bar_offset ?? 0,
    barCount: viewport.bar_count,
    lastCandleIndex: viewport.last_candle_index,
  };
}
