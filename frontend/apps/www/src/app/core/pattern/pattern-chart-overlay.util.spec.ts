// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  shouldClearPatternOverlays,
  shouldPaintPatternOverlays,
  type PatternOverlayPaintContext,
} from './pattern-chart-overlay.util';

function baseCtx(
  overrides: Partial<PatternOverlayPaintContext> = {},
): PatternOverlayPaintContext {
  return {
    enabled: true,
    overlayGeneration: 1,
    chartShellGeneration: 1,
    repaintRequest: 0,
    lastPaintedGeneration: 1,
    lastPaintedChartShell: 1,
    lastPaintedRepaintRequest: 0,
    hasDrawableOverlays: true,
    chartReady: true,
    ...overrides,
  };
}

describe('pattern-chart-overlay.util', () => {
  it('clears overlays when generation is zero', () => {
    expect(shouldClearPatternOverlays(true, 0)).toBe(true);
    expect(shouldClearPatternOverlays(true, 1)).toBe(false);
    expect(shouldClearPatternOverlays(false, 0)).toBe(false);
  });

  it('does not repaint when overlay state is stable', () => {
    expect(shouldPaintPatternOverlays(baseCtx())).toBe(false);
  });

  it('repaints on new overlay generation', () => {
    expect(
      shouldPaintPatternOverlays(
        baseCtx({ overlayGeneration: 2, lastPaintedGeneration: 1 }),
      ),
    ).toBe(true);
  });

  it('repaints after chart shell rebuild', () => {
    expect(
      shouldPaintPatternOverlays(
        baseCtx({ chartShellGeneration: 2, lastPaintedChartShell: 1 }),
      ),
    ).toBe(true);
  });

  it('repaints on explicit repaint request', () => {
    expect(
      shouldPaintPatternOverlays(
        baseCtx({ repaintRequest: 1, lastPaintedRepaintRequest: 0 }),
      ),
    ).toBe(true);
  });

  it('does not repaint when chart is not ready', () => {
    expect(shouldPaintPatternOverlays(baseCtx({ chartReady: false }))).toBe(
      false,
    );
  });

  it('does not repaint when nothing is drawable', () => {
    expect(
      shouldPaintPatternOverlays(baseCtx({ hasDrawableOverlays: false })),
    ).toBe(false);
  });
});
