// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { isPlanPatternRecoSectionInViewLocally } from './plan-pattern-reco-section.util';
import type { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import type { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import type { PatternRecoChartShellService } from './pattern-reco-chart-shell.service';
import type { ScreenshotService } from '../shell/screenshot.service';
import { delayMs } from '../shell/delay.util';

/** Max wait for markOverlaysApplied after a single imperative paint flush. */
export const PATTERN_PAINT_ACK_TIMEOUT_MS = 2_000;

/** Per-attempt cap while waiting for paint ACK during the ready-retry loop. */
export const PAINT_ATTEMPT_ACK_TIMEOUT_MS = 500;

/** Extra wait after paint ack before annotated screenshot capture. */
export const PATTERN_TURN_POST_PAINT_BUFFER_MS = 3_000;

/** Popup→main postMessage RPC deadline for overlay paint + annotated capture. */
export const PATTERN_TURN_RPC_TIMEOUT_MS =
  PATTERN_PAINT_ACK_TIMEOUT_MS + PATTERN_TURN_POST_PAINT_BUFFER_MS;

/** Popup→main RPC deadline for trading-plan overlay apply. */
export const PATTERN_TRADING_PLAN_APPLY_TIMEOUT_MS = 6_000;

/** Popup→main RPC deadline for storing vision-base screenshot. */
export const PATTERN_STORE_VISION_BASE_TIMEOUT_MS = 5_000;

/** Popup→main RPC deadline for chart viewport query. */
export const PATTERN_VIEWPORT_REQUEST_TIMEOUT_MS = 2_000;

/** Popup→main RPC deadline for in-view section check. */
export const PATTERN_IN_VIEW_REQUEST_TIMEOUT_MS = 2_000;

export interface PatternOverlayPaintResult {
  ok: boolean;
  priceLineCount: number;
  trendlineCount: number;
  reason?: string;
}

export interface PatternChartReadyContext {
  ohlcLoad: CenterOhlcLoadService;
  layoutService: CenterSectionsLayoutService;
  screenshotService: ScreenshotService;
  chartShell: PatternRecoChartShellService;
}

/** Yields to Angular and waits two animation frames before reading paint ACK. */
export async function flushPatternOverlayPaintFrames(): Promise<void> {
  await delayMs(0);
  for (let frame = 0; frame < 2; frame += 1) {
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });
  }
}

/**
 * True when the pattern-reco section is in view, has candles, and its LWC chart
 * shell is active. Requires an active shell (no DOM-only fallback) so preflight
 * only passes when overlays can actually be painted.
 */
export function isPatternRecoChartReady(
  ctx: PatternChartReadyContext,
): boolean {
  if (ctx.ohlcLoad.data().candles.length === 0) {
    return false;
  }
  if (
    !isPlanPatternRecoSectionInViewLocally(
      ctx.layoutService,
      ctx.screenshotService,
    )
  ) {
    return false;
  }
  return ctx.chartShell.hasActiveShell();
}

/** Maps a paint ACK to overlay step success for the turn pipeline. */
export function overlayResultFromPaint(
  paint: PatternOverlayPaintResult,
  drawable: { overlays: number; trendlines: number },
): PatternOverlayPaintResult {
  const drawableTotal = drawable.overlays + drawable.trendlines;
  const appliedTotal = paint.priceLineCount + paint.trendlineCount;
  if (drawableTotal === 0) {
    return { ok: true, priceLineCount: 0, trendlineCount: 0 };
  }
  if (paint.ok && appliedTotal > 0) {
    return paint;
  }
  return {
    ok: false,
    priceLineCount: paint.priceLineCount,
    trendlineCount: paint.trendlineCount,
    reason: paint.reason ?? 'overlay_failed',
  };
}
