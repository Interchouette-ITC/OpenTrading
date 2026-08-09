// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PatternRecoCrossWindowService } from './pattern-reco-cross-window.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { ChartTimeScaleSyncService } from '../chart/sync/chart-time-scale-sync.service';
import type { PatternPayload } from '../ai/llm-chat.service';
import { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import { ScreenshotService } from '../shell/screenshot.service';
import { SectionScreenshotCaptureService } from '../shell/section-screenshot-capture.service';
import { PatternRichExportService } from './pattern-rich-export.service';
import type { TradingPlanPayload } from '../ai/conversation.service';
import { PatternRecoChartShellService } from './pattern-reco-chart-shell.service';
import { PatternOverlayPaintDriver } from './pattern-overlay-paint-driver.service';
import { PatternTurnPipelineService } from './pattern-turn-pipeline.service';
import { postMessageTargetOrigin } from '../constants/api.constants';

function patternTurnPipelineMock() {
  return {
    runTurnSteps: vi.fn().mockResolvedValue({
      ok: true,
      overlayResult: { ok: true, priceLineCount: 2, trendlineCount: 1 },
      viewport: sampleViewport,
      annotatedBuffer: new Uint8Array([137, 80, 78, 71]).buffer,
      annotatedLabel: 'Rectangle',
    }),
  };
}

function patternOverlayPaintDriverMock() {
  return {
    flushPaint: vi.fn(),
    registerFlushPaint: vi.fn(),
    unregisterFlushPaint: vi.fn(),
    paintAndWaitUntilReady: vi.fn().mockResolvedValue({
      ok: true,
      priceLineCount: 2,
      trendlineCount: 1,
    }),
  };
}

function chartShellMock() {
  return {
    hasActiveShell: vi.fn().mockReturnValue(true),
    setShellReady: vi.fn(),
  };
}

function mockPatternRecoSectionElement(): HTMLElement {
  const chartContainer = document.createElement('div');
  chartContainer.className = 'price-chart__container';
  Object.defineProperty(chartContainer, 'clientWidth', {
    value: 800,
    configurable: true,
  });
  Object.defineProperty(chartContainer, 'clientHeight', {
    value: 400,
    configurable: true,
  });
  const section = document.createElement('section');
  section.appendChild(chartContainer);
  return section;
}

function samplePayload(): PatternPayload {
  return {
    patterns: [
      {
        id: 'rectangle_range',
        name: 'Rectangle',
        bias: 'neutral',
        targets: [100],
        invalidation: 90,
        lines: [
          {
            label: 'upper',
            fromTime: 1,
            fromPrice: 100,
            toTime: 2,
            toPrice: 100,
          },
        ],
      },
    ],
  };
}

const sampleViewport = {
  bar_offset: 400,
  bar_count: 80,
  price_low: 63_000,
  price_high: 65_000,
};

const samplePlan: TradingPlanPayload = {
  direction: 'LONG',
  entry: '100',
  targets: ['110'],
  invalidation: '95',
  timing: '1h',
};

describe('PatternRecoCrossWindowService', () => {
  let patternRecognition: {
    setLatest: ReturnType<typeof vi.fn>;
    setTradingPlan: ReturnType<typeof vi.fn>;
    setChartViewport: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
    awaitOverlayPaint: ReturnType<typeof vi.fn>;
    countDrawableElementsForPayload: ReturnType<typeof vi.fn>;
    countDrawableElementsForPlan: ReturnType<typeof vi.fn>;
    requestRepaint: ReturnType<typeof vi.fn>;
  };
  let ohlcLoad: { data: ReturnType<typeof vi.fn> };
  let chartTimeScaleSync: {
    getLogicalRangeForSyncId: ReturnType<typeof vi.fn>;
    getReferenceCandleLogicalRange: ReturnType<typeof vi.fn>;
  };
  let layoutService: {
    patternRecoSectionId: ReturnType<typeof vi.fn>;
  };
  let screenshotService: {
    getSectionElement: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    patternRecognition = {
      setLatest: vi.fn(),
      setTradingPlan: vi.fn(),
      setChartViewport: vi.fn(),
      clear: vi.fn(),
      awaitOverlayPaint: vi.fn().mockResolvedValue({
        ok: true,
        priceLineCount: 2,
        trendlineCount: 1,
      }),
      countDrawableElementsForPayload: vi.fn().mockReturnValue({
        overlays: 2,
        trendlines: 1,
      }),
      countDrawableElementsForPlan: vi.fn().mockReturnValue({
        overlays: 3,
        trendlines: 0,
      }),
      requestRepaint: vi.fn(),
    };
    ohlcLoad = {
      data: vi.fn().mockReturnValue({
        loading: false,
        candles: [
          {
            open_time: 0,
            open: 1,
            high: 2,
            low: 0.5,
            close: 1.5,
            volume: 1,
          },
        ],
      }),
    };
    chartTimeScaleSync = {
      getLogicalRangeForSyncId: vi.fn().mockReturnValue(null),
      getReferenceCandleLogicalRange: vi.fn().mockReturnValue(null),
    };
    layoutService = {
      patternRecoSectionId: vi.fn().mockReturnValue('section-pattern'),
    };
    screenshotService = {
      getSectionElement: vi
        .fn()
        .mockReturnValue(mockPatternRecoSectionElement()),
    };

    TestBed.configureTestingModule({
      providers: [
        PatternRecoCrossWindowService,
        { provide: PatternRecognitionService, useValue: patternRecognition },
        { provide: CenterOhlcLoadService, useValue: ohlcLoad },
        { provide: ChartTimeScaleSyncService, useValue: chartTimeScaleSync },
        { provide: CenterSectionsLayoutService, useValue: layoutService },
        { provide: ScreenshotService, useValue: screenshotService },
        {
          provide: SectionScreenshotCaptureService,
          useValue: {
            capturePatternRecoSectionInView: vi.fn().mockResolvedValue({
              label: 'annotated',
              blob: new Blob(),
              origin: 'in view',
            }),
          },
        },
        {
          provide: PatternRichExportService,
          useValue: {
            compositeFromInput: vi.fn().mockResolvedValue({
              ok: true,
              dataUrl: 'data:image/png;base64,rich',
              label: 'Rich',
            }),
            buildRichCardFromVisionBase: vi.fn().mockResolvedValue({
              ok: true,
              payload: {
                label: 'Rich',
                mimeType: 'image/svg+xml',
                dataUrl: '',
                displayUrl: 'blob:rich',
              },
              svgMarkup: '<svg></svg>',
              label: 'Rich',
              mimeType: 'image/svg+xml',
            }),
          },
        },
        {
          provide: PatternRecoChartShellService,
          useValue: chartShellMock(),
        },
        {
          provide: PatternOverlayPaintDriver,
          useValue: patternOverlayPaintDriverMock(),
        },
        {
          provide: PatternTurnPipelineService,
          useValue: patternTurnPipelineMock(),
        },
      ],
    });
  });

  it('applyTradingPlanOnMainAndWait returns not_chat_popup when not a popup', async () => {
    const service = TestBed.inject(PatternRecoCrossWindowService);
    const result = await service.applyTradingPlanOnMainAndWait(samplePlan);
    expect(result.ok).toBe(false);
    expect(result.reason).toBe('not_chat_popup');
  });

  it('replies CHART_VIEWPORT when main receives GET_CHART_VIEWPORT', async () => {
    TestBed.inject(PatternRecoCrossWindowService);
    ohlcLoad.data.mockReturnValue({
      candles: Array.from({ length: 100 }, (_, index) => ({
        open_time: index * 3_600_000,
        open: 100,
        high: 110,
        low: 90,
        close: 105,
        volume: 1,
      })),
    });
    chartTimeScaleSync.getLogicalRangeForSyncId.mockReturnValue({
      from: 10,
      to: 90,
    });
    const postMessage = vi.fn();
    const source = { postMessage } as unknown as Window;

    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'screenshot-sync',
          kind: 'GET_CHART_VIEWPORT',
          requestId: 3,
        },
        origin: window.location.origin,
        source,
      }),
    );

    await vi.waitFor(() => {
      expect(postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'CHART_VIEWPORT',
          requestId: 3,
          viewport: expect.objectContaining({
            bar_offset: 10,
            bar_count: 80,
          }),
        }),
        postMessageTargetOrigin(),
      );
    });
  });

  it('replies PATTERN_RECO_IN_VIEW_REPLY when main receives PATTERN_RECO_IN_VIEW', async () => {
    TestBed.inject(PatternRecoCrossWindowService);
    const postMessage = vi.fn();
    const source = { postMessage } as unknown as Window;

    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'screenshot-sync',
          kind: 'PATTERN_RECO_IN_VIEW',
          requestId: 11,
        },
        origin: window.location.origin,
        source,
      }),
    );

    await vi.waitFor(() => {
      expect(postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'PATTERN_RECO_IN_VIEW_REPLY',
          requestId: 11,
          inView: true,
        }),
        postMessageTargetOrigin(),
      );
    });
  });

  it('replies PATTERN_OVERLAYS_APPLIED when main receives TRADING_PLAN_OVERLAY', async () => {
    TestBed.inject(PatternRecoCrossWindowService);
    const paintDriver = TestBed.inject(
      PatternOverlayPaintDriver,
    ) as unknown as ReturnType<typeof patternOverlayPaintDriverMock>;
    const postMessage = vi.fn();
    const source = { postMessage } as unknown as Window;

    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'screenshot-sync',
          kind: 'TRADING_PLAN_OVERLAY',
          requestId: 9,
          plan: samplePlan,
        },
        origin: window.location.origin,
        source,
      }),
    );

    await vi.waitFor(() => {
      expect(patternRecognition.setTradingPlan).toHaveBeenCalledWith(
        samplePlan,
      );
      expect(paintDriver.paintAndWaitUntilReady).toHaveBeenCalled();
      expect(postMessage).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: 'PATTERN_OVERLAYS_APPLIED',
          requestId: 9,
          ok: true,
        }),
        postMessageTargetOrigin(),
      );
    });
  });

  describe('popup apply concurrency', () => {
    beforeEach(() => {
      Object.defineProperty(window, 'opener', {
        configurable: true,
        value: { closed: false, postMessage: vi.fn() },
      });
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          PatternRecoCrossWindowService,
          { provide: PatternRecognitionService, useValue: patternRecognition },
          { provide: CenterOhlcLoadService, useValue: ohlcLoad },
          { provide: ChartTimeScaleSyncService, useValue: chartTimeScaleSync },
          { provide: CenterSectionsLayoutService, useValue: layoutService },
          { provide: ScreenshotService, useValue: screenshotService },
          {
            provide: PatternRecoChartShellService,
            useValue: chartShellMock(),
          },
          {
            provide: PatternOverlayPaintDriver,
            useValue: patternOverlayPaintDriverMock(),
          },
          {
            provide: PatternTurnPipelineService,
            useValue: patternTurnPipelineMock(),
          },
        ],
      });
    });

    afterEach(() => {
      Object.defineProperty(window, 'opener', {
        configurable: true,
        value: null,
      });
    });

    it('resolves trading plan apply reply', async () => {
      const service = TestBed.inject(PatternRecoCrossWindowService);
      const mainWindow = {} as Window;

      const planPromise = service.applyTradingPlanOnMainAndWait(samplePlan);

      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'screenshot-sync',
            kind: 'PATTERN_OVERLAYS_APPLIED',
            requestId: 1,
            ok: true,
            priceLineCount: 3,
            trendlineCount: 0,
          },
          origin: window.location.origin,
          source: mainWindow,
        }),
      );

      await expect(planPromise).resolves.toEqual({
        ok: true,
        priceLineCount: 3,
        trendlineCount: 0,
      });
    });

    it('storeVisionBaseOnMain starts RPC timeout after postMessage', async () => {
      vi.useFakeTimers();
      const slowBlob = {
        arrayBuffer: () =>
          new Promise<ArrayBuffer>((resolve) => {
            setTimeout(() => resolve(new ArrayBuffer(8)), 100);
          }),
      } as Blob;
      const service = TestBed.inject(PatternRecoCrossWindowService);
      const promise = service.storeVisionBaseOnMain(1, slowBlob, null, 5000);
      await vi.advanceTimersByTimeAsync(100);
      const postMessage = (
        window.opener as { postMessage: ReturnType<typeof vi.fn> }
      ).postMessage;
      expect(postMessage).toHaveBeenCalled();
      const requestId = postMessage.mock.calls[0][0].requestId as number;
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'screenshot-sync',
            kind: 'STORE_VISION_BASE_RESULT',
            requestId,
            ok: true,
          },
          origin: window.location.origin,
        }),
      );
      await expect(promise).resolves.toBe(true);
      vi.useRealTimers();
    });
  });

  describe('pattern turn RPC', () => {
    beforeEach(() => {
      Object.defineProperty(window, 'opener', {
        configurable: true,
        value: { closed: false, postMessage: vi.fn() },
      });
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          PatternRecoCrossWindowService,
          { provide: PatternRecognitionService, useValue: patternRecognition },
          { provide: CenterOhlcLoadService, useValue: ohlcLoad },
          { provide: ChartTimeScaleSyncService, useValue: chartTimeScaleSync },
          { provide: CenterSectionsLayoutService, useValue: layoutService },
          { provide: ScreenshotService, useValue: screenshotService },
          {
            provide: PatternRecoChartShellService,
            useValue: chartShellMock(),
          },
          {
            provide: SectionScreenshotCaptureService,
            useValue: {
              capturePatternRecoSectionInView: vi.fn(),
            },
          },
          {
            provide: PatternRichExportService,
            useValue: {
              compositeFromInput: vi.fn(),
              buildRichCardFromVisionBase: vi.fn(),
            },
          },
          {
            provide: PatternOverlayPaintDriver,
            useValue: patternOverlayPaintDriverMock(),
          },
          {
            provide: PatternTurnPipelineService,
            useValue: patternTurnPipelineMock(),
          },
        ],
      });
    });

    afterEach(() => {
      Object.defineProperty(window, 'opener', {
        configurable: true,
        value: null,
      });
    });

    it('ignores stale PATTERN_TURN_APPLY_RESULT when requestId does not match', async () => {
      const service = TestBed.inject(PatternRecoCrossWindowService);
      const pending = service.runPatternTurnApply({
        turnId: 5,
        payload: samplePayload(),
      });

      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'screenshot-sync',
            kind: 'PATTERN_TURN_APPLY_RESULT',
            requestId: 999,
            turnId: 5,
            ok: true,
            overlayResult: {
              ok: true,
              priceLineCount: 1,
              trendlineCount: 0,
            },
          },
          origin: window.location.origin,
        }),
      );

      const postMessage = (
        window.opener as { postMessage: ReturnType<typeof vi.fn> }
      ).postMessage;
      const requestId = postMessage.mock.calls[0][0].requestId as number;
      const buffer = new ArrayBuffer(4);
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'screenshot-sync',
            kind: 'PATTERN_TURN_APPLY_RESULT',
            requestId,
            turnId: 5,
            ok: true,
            overlayResult: {
              ok: true,
              priceLineCount: 2,
              trendlineCount: 1,
            },
            annotatedLabel: 'Annotated',
            annotatedBuffer: buffer,
          },
          origin: window.location.origin,
        }),
      );

      const result = await pending;
      expect(result.ok).toBe(true);
      expect(result.annotatedLabel).toBe('Annotated');
      expect(result.overlayResult.priceLineCount).toBe(2);
    });

    it('resolves superseded runPatternTurnApply when a newer RPC starts', async () => {
      const service = TestBed.inject(PatternRecoCrossWindowService);
      const first = service.runPatternTurnApply({
        turnId: 1,
        payload: samplePayload(),
      });
      const second = service.runPatternTurnApply({
        turnId: 2,
        payload: samplePayload(),
      });
      await expect(first).resolves.toMatchObject({
        ok: false,
        reason: 'superseded',
      });
      const postMessage = (
        window.opener as { postMessage: ReturnType<typeof vi.fn> }
      ).postMessage;
      const requestId = postMessage.mock.calls[1][0].requestId as number;
      window.dispatchEvent(
        new MessageEvent('message', {
          data: {
            type: 'screenshot-sync',
            kind: 'PATTERN_TURN_APPLY_RESULT',
            requestId,
            turnId: 2,
            ok: true,
            overlayResult: {
              ok: true,
              priceLineCount: 2,
              trendlineCount: 1,
            },
            annotatedBuffer: new ArrayBuffer(4),
          },
          origin: window.location.origin,
        }),
      );
      await expect(second).resolves.toMatchObject({ ok: true });
    });
  });
});
