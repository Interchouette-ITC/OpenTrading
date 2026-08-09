// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it, vi, afterEach } from 'vitest';
import { shouldPaintPatternOverlays } from '../../pattern/pattern-chart-overlay.util';

/** Mirrors price-chart overlay paint scheduling (one rAF per burst). */
function createOverlayPaintScheduler(runPaint: () => void): {
  schedule: () => void;
  cancel: () => void;
} {
  let frameId: number | null = null;
  return {
    schedule(): void {
      if (frameId != null) {
        return;
      }
      frameId = requestAnimationFrame(() => {
        frameId = null;
        runPaint();
      });
    },
    cancel(): void {
      if (frameId != null) {
        cancelAnimationFrame(frameId);
        frameId = null;
      }
    },
  };
}

describe('overlay paint scheduling', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('coalesces multiple schedule calls into one animation frame', () => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      queueMicrotask(() => cb(0));
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const runPaint = vi.fn();
    const scheduler = createOverlayPaintScheduler(runPaint);
    scheduler.schedule();
    scheduler.schedule();
    scheduler.schedule();

    return Promise.resolve().then(() => {
      expect(runPaint).toHaveBeenCalledTimes(1);
    });
  });

  it('stable overlay state does not request repaint', () => {
    expect(
      shouldPaintPatternOverlays({
        enabled: true,
        overlayGeneration: 1,
        chartShellGeneration: 1,
        repaintRequest: 0,
        lastPaintedGeneration: 1,
        lastPaintedChartShell: 1,
        lastPaintedRepaintRequest: 0,
        hasDrawableOverlays: true,
        chartReady: true,
      }),
    ).toBe(false);
  });

  it('new overlay generation requests repaint', () => {
    expect(
      shouldPaintPatternOverlays({
        enabled: true,
        overlayGeneration: 2,
        chartShellGeneration: 1,
        repaintRequest: 0,
        lastPaintedGeneration: 1,
        lastPaintedChartShell: 1,
        lastPaintedRepaintRequest: 0,
        hasDrawableOverlays: true,
        chartReady: true,
      }),
    ).toBe(true);
  });
});
