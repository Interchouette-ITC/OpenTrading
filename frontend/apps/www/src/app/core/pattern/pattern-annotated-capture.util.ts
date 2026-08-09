// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { ScreenshotImage } from '../shell/screenshot.service';
import { flushPatternOverlayPaintFrames } from './pattern-chart-ready.util';

/**
 * Flushes pending paint frames once, then invokes capture once. Assumes overlays
 * are already ACK'd by the paint driver; performs no retries and rethrows any
 * capture error to the caller.
 */
export async function capturePatternRecoAfterPaint(
  capture: () => Promise<ScreenshotImage>,
): Promise<ScreenshotImage> {
  await flushPatternOverlayPaintFrames();
  return capture();
}
