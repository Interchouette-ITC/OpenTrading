// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NgZone } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PatternTurnPipelineService } from './pattern-turn-pipeline.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { PatternOverlayPaintDriver } from './pattern-overlay-paint-driver.service';
import { PatternAnnotatedScreenshotService } from './pattern-annotated-screenshot.service';
import { PatternRichExportService } from './pattern-rich-export.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import { PatternRecoChartShellService } from './pattern-reco-chart-shell.service';
import { ScreenshotService } from '../shell/screenshot.service';
import type { PatternPayload } from '../ai/llm-chat.service';

describe('PatternTurnPipelineService', () => {
  let service: PatternTurnPipelineService;
  let annotatedScreenshot: {
    captureInMainWindow: ReturnType<typeof vi.fn>;
  };
  let paintDriver: { paintAndWaitUntilReady: ReturnType<typeof vi.fn> };

  const payload: PatternPayload = {
    patterns: [{ id: 'wedge', name: 'Wedge', bias: 'neutral' }],
  };

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      setTimeout(() => cb(0), 0);
      return 1;
    });
    annotatedScreenshot = {
      captureInMainWindow: vi.fn().mockResolvedValue({
        label: 'annotated',
        blob: new Blob(['x']),
        origin: 'in view',
      }),
    };
    paintDriver = {
      paintAndWaitUntilReady: vi
        .fn()
        .mockResolvedValue({ ok: true, priceLineCount: 0, trendlineCount: 0 }),
    };
    const patternRecognition = {
      overlayGenerationSignal: vi.fn().mockReturnValue(1),
      countDrawableElementsForPayload: vi
        .fn()
        .mockReturnValue({ overlays: 0, trendlines: 0 }),
      setChartViewport: vi.fn(),
      setGeometryResolveContext: vi.fn(),
      setLatest: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        PatternTurnPipelineService,
        { provide: NgZone, useValue: { run: (fn: () => unknown) => fn() } },
        { provide: PatternRecognitionService, useValue: patternRecognition },
        { provide: PatternOverlayPaintDriver, useValue: paintDriver },
        {
          provide: PatternAnnotatedScreenshotService,
          useValue: annotatedScreenshot,
        },
        {
          provide: PatternRichExportService,
          useValue: {
            getVisionBaseForTurn: vi.fn().mockReturnValue(undefined),
          },
        },
        { provide: CenterOhlcLoadService, useValue: {} },
        { provide: CenterSectionsLayoutService, useValue: {} },
        { provide: PatternRecoChartShellService, useValue: {} },
        { provide: ScreenshotService, useValue: {} },
      ],
    });
    service = TestBed.inject(PatternTurnPipelineService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('captures the annotated screenshot once after overlays', async () => {
    const result = await service.runTurnSteps(
      { turnId: 1, payload, chartViewport: null, inView: true },
      () => null,
    );

    expect(result.ok).toBe(true);
    expect(result.annotatedBuffer).not.toBeNull();
    expect(annotatedScreenshot.captureInMainWindow).toHaveBeenCalledTimes(1);
  });

  it('fails cleanly when capture throws, without retrying', async () => {
    annotatedScreenshot.captureInMainWindow.mockRejectedValue(
      new Error('No chart canvas found in this section'),
    );

    const result = await service.runTurnSteps(
      { turnId: 2, payload, chartViewport: null, inView: true },
      () => null,
    );

    expect(result.ok).toBe(false);
    expect(result.annotatedBuffer).toBeNull();
    expect(result.reason).toBe('No chart canvas found in this section');
    expect(annotatedScreenshot.captureInMainWindow).toHaveBeenCalledTimes(1);
  });

  it('does not capture when the section is not in view', async () => {
    const result = await service.runTurnSteps(
      { turnId: 3, payload, chartViewport: null, inView: false },
      () => null,
    );

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('not_in_view');
    expect(annotatedScreenshot.captureInMainWindow).not.toHaveBeenCalled();
  });
});
