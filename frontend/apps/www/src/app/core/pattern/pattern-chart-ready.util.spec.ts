// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  PATTERN_TURN_RPC_TIMEOUT_MS,
  isPatternRecoChartReady,
  overlayResultFromPaint,
} from './pattern-chart-ready.util';

function inViewContextParts(): {
  layoutService: never;
  screenshotService: never;
} {
  const container = document.createElement('div');
  Object.defineProperty(container, 'clientWidth', { value: 100 });
  Object.defineProperty(container, 'clientHeight', { value: 100 });
  const sectionEl = { querySelector: () => container };
  return {
    layoutService: {
      patternRecoSectionId: () => 'section',
    } as never,
    screenshotService: {
      getSectionElement: () => sectionEl,
    } as never,
  };
}

describe('pattern-chart-ready.util', () => {
  it('is true when shell is active, candles present, and section in view', () => {
    const parts = inViewContextParts();
    const ready = isPatternRecoChartReady({
      ohlcLoad: {
        data: () => ({ loading: false, candles: [{}] }),
      } as never,
      layoutService: parts.layoutService,
      screenshotService: parts.screenshotService,
      chartShell: {
        hasActiveShell: () => true,
      } as never,
    });
    expect(ready).toBe(true);
  });

  it('is false when the chart shell is not active', () => {
    const parts = inViewContextParts();
    const ready = isPatternRecoChartReady({
      ohlcLoad: {
        data: () => ({ loading: false, candles: [{}] }),
      } as never,
      layoutService: parts.layoutService,
      screenshotService: parts.screenshotService,
      chartShell: {
        hasActiveShell: () => false,
      } as never,
    });
    expect(ready).toBe(false);
  });

  it('is false when OHLC has no candles', () => {
    const ready = isPatternRecoChartReady({
      ohlcLoad: {
        data: () => ({ loading: false, candles: [] }),
      } as never,
      layoutService: {
        patternRecoSectionId: () => 'section',
      } as never,
      screenshotService: {
        getSectionElement: () => ({
          querySelector: () => ({ clientWidth: 100, clientHeight: 100 }),
        }),
      } as never,
      chartShell: {
        hasActiveShell: () => true,
      } as never,
    });
    expect(ready).toBe(false);
  });

  it('rpc timeout covers one paint ack plus capture slack', () => {
    expect(PATTERN_TURN_RPC_TIMEOUT_MS).toBe(5_000);
  });

  it('overlayResultFromPaint requires primitives when drawable exist', () => {
    expect(
      overlayResultFromPaint(
        {
          ok: false,
          priceLineCount: 0,
          trendlineCount: 0,
          reason: 'paint_timeout',
        },
        { overlays: 2, trendlines: 1 },
      ),
    ).toEqual({
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'paint_timeout',
    });
    expect(
      overlayResultFromPaint(
        { ok: true, priceLineCount: 2, trendlineCount: 1 },
        { overlays: 2, trendlines: 1 },
      ),
    ).toEqual({
      ok: true,
      priceLineCount: 2,
      trendlineCount: 1,
    });
  });
});
