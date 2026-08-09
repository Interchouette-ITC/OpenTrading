// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PatternTurnCoordinatorService } from './pattern-turn-coordinator.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { PatternRecoCrossWindowService } from './pattern-reco-cross-window.service';
import { PatternTurnPipelineService } from './pattern-turn-pipeline.service';
import { PatternRichExportService } from './pattern-rich-export.service';
import type { PatternPayload } from '../ai/llm-chat.service';

function samplePayload(): PatternPayload {
  return {
    patterns: [
      {
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
        targets: [100],
        invalidation: 110,
        lines: [
          {
            label: 'neckline',
            fromTime: 1,
            fromPrice: 100,
            toTime: 2,
            toPrice: 100,
          },
        ],
      },
    ],
    chart_viewport: {
      bar_offset: 10,
      bar_count: 80,
      price_low: 90,
      price_high: 120,
    },
  };
}

describe('PatternTurnCoordinatorService', () => {
  let coordinator: PatternTurnCoordinatorService;
  let patternRecognition: {
    setChartViewport: ReturnType<typeof vi.fn>;
    ensureChartViewportFallback: ReturnType<typeof vi.fn>;
    getChartViewport: ReturnType<typeof vi.fn>;
    getCachedOverlayGeometry: ReturnType<typeof vi.fn>;
    setGeometryResolveContext: ReturnType<typeof vi.fn>;
  };
  let patternRecoCrossWindow: {
    isChatPopup: ReturnType<typeof vi.fn>;
    isPlanPatternRecoSectionInViewLocally: ReturnType<typeof vi.fn>;
    isPlanPatternRecoSectionInView: ReturnType<typeof vi.fn>;
    resolveChartViewportLocally: ReturnType<typeof vi.fn>;
    runPatternTurnApply: ReturnType<typeof vi.fn>;
  };
  let patternTurnPipeline: {
    runTurnSteps: ReturnType<typeof vi.fn>;
  };
  let patternRichExport: {
    buildRichCardFromVisionBase: ReturnType<typeof vi.fn>;
    clearVisionBaseForTurn: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    patternRecognition = {
      setChartViewport: vi.fn(),
      ensureChartViewportFallback: vi.fn(),
      getChartViewport: vi.fn().mockReturnValue(samplePayload().chart_viewport),
      getCachedOverlayGeometry: vi.fn().mockReturnValue(null),
      setGeometryResolveContext: vi.fn(),
    };
    patternRecoCrossWindow = {
      isChatPopup: vi.fn().mockReturnValue(false),
      isPlanPatternRecoSectionInViewLocally: vi.fn().mockReturnValue(true),
      isPlanPatternRecoSectionInView: vi.fn().mockResolvedValue(true),
      resolveChartViewportLocally: vi.fn().mockReturnValue(null),
      runPatternTurnApply: vi.fn(),
    };
    patternTurnPipeline = {
      runTurnSteps: vi.fn().mockResolvedValue({
        ok: true,
        overlayResult: { ok: true, priceLineCount: 2, trendlineCount: 1 },
        viewport: samplePayload().chart_viewport,
        annotatedBuffer: new Uint8Array([137, 80, 78, 71]).buffer,
        annotatedLabel: 'Double Top',
      }),
    };
    const richPayload = {
      label: 'Rich card',
      mimeType: 'image/svg+xml' as const,
      dataUrl: '',
      displayUrl: 'blob:rich-test',
      width: 640,
      height: 400,
    };
    patternRichExport = {
      buildRichCardFromVisionBase: vi.fn().mockResolvedValue({
        ok: true,
        payload: richPayload,
        svgMarkup: '<svg></svg>',
        label: 'Rich card',
        mimeType: 'image/svg+xml',
      }),
      clearVisionBaseForTurn: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [
        PatternTurnCoordinatorService,
        { provide: PatternRecognitionService, useValue: patternRecognition },
        {
          provide: PatternRecoCrossWindowService,
          useValue: patternRecoCrossWindow,
        },
        { provide: PatternTurnPipelineService, useValue: patternTurnPipeline },
        { provide: PatternRichExportService, useValue: patternRichExport },
      ],
    });
    coordinator = TestBed.inject(PatternTurnCoordinatorService);
  });

  it('finishTurn awaits in-flight frame and returns screenshots', async () => {
    const turnId = coordinator.beginTurn({ richExport: true });
    coordinator.submitPatternFrame(turnId, samplePayload());
    const result = await coordinator.finishTurn(turnId);
    expect(result.patternScreenshot?.mimeType).toBe('image/png');
    expect(result.patternScreenshot?.displayUrl).toMatch(/^blob:/);
    expect(result.patternScreenshotRich?.mimeType).toBe('image/svg+xml');
    expect(result.patternScreenshotRich?.displayUrl).toBe('blob:rich-test');
    expect(result.patternScreenshotRich?.label).toBe('Rich card');
    expect(patternTurnPipeline.runTurnSteps).toHaveBeenCalled();
    expect(patternRichExport.buildRichCardFromVisionBase).toHaveBeenCalled();
    expect(patternRichExport.clearVisionBaseForTurn).toHaveBeenCalledWith(
      turnId,
    );
  });

  it('supersedes stale frame results when a newer frame arrives', async () => {
    patternTurnPipeline.runTurnSteps.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(
            () =>
              resolve({
                ok: true,
                overlayResult: {
                  ok: true,
                  priceLineCount: 2,
                  trendlineCount: 1,
                },
                viewport: samplePayload().chart_viewport,
                annotatedBuffer: new Uint8Array([1, 2, 3]).buffer,
                annotatedLabel: 'Double Top',
              }),
            50,
          );
        }),
    );

    const turnId = coordinator.beginTurn({ richExport: false });
    coordinator.submitPatternFrame(turnId, samplePayload());
    coordinator.submitPatternFrame(turnId, samplePayload());
    const result = await coordinator.finishTurn(turnId);
    expect(result.patternScreenshot).toBeDefined();
  });

  it('records no screenshot when pipeline fails to paint overlays', async () => {
    patternTurnPipeline.runTurnSteps.mockResolvedValue({
      ok: false,
      reason: 'overlay_failed',
      overlayResult: {
        ok: false,
        priceLineCount: 0,
        trendlineCount: 0,
        reason: 'overlay_failed',
      },
      viewport: null,
      annotatedBuffer: null,
    });
    const turnId = coordinator.beginTurn({ richExport: false });
    coordinator.submitPatternFrame(turnId, samplePayload());
    const result = await coordinator.finishTurn(turnId);
    expect(result.patternScreenshot).toBeUndefined();
  });

  it('popup path skips rpc when main chart section is not in view', async () => {
    patternRecoCrossWindow.isChatPopup.mockReturnValue(true);
    patternRecoCrossWindow.isPlanPatternRecoSectionInView.mockResolvedValue(
      false,
    );
    const turnId = coordinator.beginTurn({ richExport: true });
    coordinator.submitPatternFrame(turnId, samplePayload());
    const result = await coordinator.finishTurn(turnId);
    expect(result.patternScreenshot).toBeUndefined();
    expect(patternRecoCrossWindow.runPatternTurnApply).not.toHaveBeenCalled();
  });

  it('cancelTurn clears turn state without finishTurn', async () => {
    const turnId = coordinator.beginTurn({ richExport: true });
    await coordinator.cancelTurn(turnId);
    const result = await coordinator.finishTurn(turnId);
    expect(result.patternScreenshot).toBeUndefined();
    expect(patternRichExport.clearVisionBaseForTurn).toHaveBeenCalledWith(
      turnId,
    );
  });

  it('popup path uses rich svg from main rpc result', async () => {
    patternRecoCrossWindow.isChatPopup.mockReturnValue(true);
    const richSvgMarkup =
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><line x1="0" y1="0" x2="10" y2="10"/></svg>';
    patternRecoCrossWindow.runPatternTurnApply.mockResolvedValue({
      requestId: 1,
      turnId: 1,
      ok: true,
      overlayResult: { ok: true, priceLineCount: 2, trendlineCount: 1 },
      viewport: samplePayload().chart_viewport,
      annotatedBuffer: new Uint8Array([137, 80, 78, 71]).buffer,
      annotatedLabel: 'Double Top',
      richSvgBuffer: new TextEncoder().encode(richSvgMarkup).buffer,
      richWidth: 640,
      richHeight: 400,
      richLabel: 'Rich from main',
    });
    const turnId = coordinator.beginTurn({ richExport: true });
    coordinator.submitPatternFrame(turnId, samplePayload());
    const result = await coordinator.finishTurn(turnId);
    expect(result.patternScreenshot).toBeDefined();
    expect(result.patternScreenshotRich).toBeDefined();
    expect(result.patternScreenshotRich?.label).toBe('Rich from main');
    expect(patternTurnPipeline.runTurnSteps).not.toHaveBeenCalled();
    expect(
      patternRichExport.buildRichCardFromVisionBase,
    ).not.toHaveBeenCalled();
  });
});
