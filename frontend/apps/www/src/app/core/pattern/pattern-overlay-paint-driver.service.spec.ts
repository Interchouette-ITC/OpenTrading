// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PatternOverlayPaintDriver } from './pattern-overlay-paint-driver.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { PatternRecoChartShellService } from './pattern-reco-chart-shell.service';

describe('PatternOverlayPaintDriver', () => {
  let driver: PatternOverlayPaintDriver;
  let patternRecognition: { awaitOverlayPaint: ReturnType<typeof vi.fn> };
  let chartShell: { hasActiveShell: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      setTimeout(() => cb(0), 0);
      return 1;
    });
    patternRecognition = {
      awaitOverlayPaint: vi.fn().mockResolvedValue({
        ok: true,
        priceLineCount: 2,
        trendlineCount: 1,
      }),
    };
    chartShell = { hasActiveShell: vi.fn().mockReturnValue(true) };
    TestBed.configureTestingModule({
      providers: [
        PatternOverlayPaintDriver,
        { provide: PatternRecognitionService, useValue: patternRecognition },
        { provide: PatternRecoChartShellService, useValue: chartShell },
      ],
    });
    driver = TestBed.inject(PatternOverlayPaintDriver);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves success without painting when nothing is drawable', async () => {
    const result = await driver.paintAndWaitUntilReady({
      overlays: 0,
      trendlines: 0,
    });
    expect(result.ok).toBe(true);
    expect(chartShell.hasActiveShell).not.toHaveBeenCalled();
    expect(patternRecognition.awaitOverlayPaint).not.toHaveBeenCalled();
  });

  it('retries until the chart shell is ready then paints', async () => {
    chartShell.hasActiveShell
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(false)
      .mockReturnValue(true);
    const flush = vi.fn();
    driver.registerFlushPaint(flush);

    const result = await driver.paintAndWaitUntilReady(
      { overlays: 2, trendlines: 1 },
      1000,
    );

    expect(result.ok).toBe(true);
    expect(flush).toHaveBeenCalled();
    expect(patternRecognition.awaitOverlayPaint).toHaveBeenCalledTimes(1);
  });

  it('returns the last failure when the shell never becomes ready', async () => {
    chartShell.hasActiveShell.mockReturnValue(false);

    const result = await driver.paintAndWaitUntilReady(
      { overlays: 2, trendlines: 1 },
      50,
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('chart_not_ready');
    expect(patternRecognition.awaitOverlayPaint).not.toHaveBeenCalled();
  });
});
