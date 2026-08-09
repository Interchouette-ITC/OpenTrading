// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Inputs for deciding whether the main chart should paint pattern overlays. */
export interface PatternOverlayPaintContext {
  enabled: boolean;
  overlayGeneration: number;
  chartShellGeneration: number;
  repaintRequest: number;
  lastPaintedGeneration: number;
  lastPaintedChartShell: number;
  lastPaintedRepaintRequest: number;
  hasDrawableOverlays: boolean;
  chartReady: boolean;
}

/** Returns true when pattern overlays should be removed from the chart. */
export function shouldClearPatternOverlays(
  enabled: boolean,
  overlayGeneration: number,
): boolean {
  return enabled && overlayGeneration === 0;
}

/**
 * Returns true when overlays should be (re)painted.
 * Repaints only when a new reco/plan arrives, the chart shell is rebuilt, or an
 * explicit repaint is requested. Live candle updates never trigger a repaint
 * because overlay series persist across candle data changes.
 */
export function shouldPaintPatternOverlays(
  ctx: PatternOverlayPaintContext,
): boolean {
  if (!ctx.enabled || ctx.overlayGeneration === 0) {
    return false;
  }
  if (!ctx.hasDrawableOverlays || !ctx.chartReady) {
    return false;
  }
  if (ctx.overlayGeneration !== ctx.lastPaintedGeneration) {
    return true;
  }
  if (ctx.chartShellGeneration !== ctx.lastPaintedChartShell) {
    return true;
  }
  if (ctx.repaintRequest !== ctx.lastPaintedRepaintRequest) {
    return true;
  }
  return false;
}
