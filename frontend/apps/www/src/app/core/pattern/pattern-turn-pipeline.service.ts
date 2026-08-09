// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { inject, Injectable, NgZone } from '@angular/core';
import type { PatternPayload } from '../ai/llm-chat.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { PatternOverlayPaintDriver } from './pattern-overlay-paint-driver.service';
import { PatternAnnotatedScreenshotService } from './pattern-annotated-screenshot.service';
import { PatternRichExportService } from './pattern-rich-export.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import { PatternRecoChartShellService } from './pattern-reco-chart-shell.service';
import { ScreenshotService } from '../shell/screenshot.service';
import type { PatternOverlaysAppliedResult } from './pattern-reco-cross-window.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import {
  PATTERN_PAINT_ACK_TIMEOUT_MS,
  isPatternRecoChartReady,
  type PatternChartReadyContext,
} from './pattern-chart-ready.util';
import { buildPatternScreenshotLabel } from './pattern-screenshot-label.util';
import { logPatternTurn } from './pattern-turn-debug.util';

export interface PatternTurnPipelineInput {
  turnId: number;
  requestId?: number;
  payload: PatternPayload;
  chartViewport: ChartViewport | null;
  inView: boolean;
}

export interface PatternTurnPipelineOutput {
  ok: boolean;
  reason?: string;
  overlayResult: PatternOverlaysAppliedResult;
  viewport: ChartViewport | null;
  annotatedBuffer: ArrayBuffer | null;
  annotatedLabel?: string;
}

/** Runs overlay paint and annotated PNG capture on the main chart window. */
@Injectable({
  providedIn: 'root',
})
export class PatternTurnPipelineService {
  private readonly ngZone = inject(NgZone);
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly patternOverlayPaintDriver = inject(
    PatternOverlayPaintDriver,
  );
  private readonly annotatedScreenshot = inject(
    PatternAnnotatedScreenshotService,
  );
  private readonly patternRichExport = inject(PatternRichExportService);
  private readonly ohlcLoad = inject(CenterOhlcLoadService);
  private readonly layoutService = inject(CenterSectionsLayoutService);
  private readonly screenshotService = inject(ScreenshotService);
  private readonly chartShell = inject(PatternRecoChartShellService);

  private chartReadyContext(): PatternChartReadyContext {
    return {
      ohlcLoad: this.ohlcLoad,
      layoutService: this.layoutService,
      screenshotService: this.screenshotService,
      chartShell: this.chartShell,
    };
  }

  /** Runs turn steps. */
  async runTurnSteps(
    input: PatternTurnPipelineInput,
    resolveViewport: () => ChartViewport | null,
  ): Promise<PatternTurnPipelineOutput> {
    const startedAt = Date.now();
    const logCtx = {
      requestId: input.requestId ?? null,
      overlayGeneration: this.patternRecognition.overlayGenerationSignal(),
    };
    let overlayResult: PatternOverlaysAppliedResult;
    let annotatedBuffer: ArrayBuffer | null = null;
    let annotatedLabel: string | undefined;
    let reason: string | undefined;
    let resolvedViewport: ChartViewport | null = input.chartViewport;

    try {
      if (!input.inView) {
        return this.failAtStep('preflight', 'not_in_view', {
          turnId: input.turnId,
          logCtx,
          startedAt,
          overlayResult: {
            ok: false,
            priceLineCount: 0,
            trendlineCount: 0,
            reason: 'not_in_view',
          },
          viewport: resolvedViewport,
        });
      }

      const drawable = this.patternRecognition.countDrawableElementsForPayload(
        input.payload,
      );
      const expectsDrawings = drawable.overlays > 0 || drawable.trendlines > 0;

      if (
        expectsDrawings &&
        !isPatternRecoChartReady(this.chartReadyContext())
      ) {
        return this.failAtStep('overlay', 'overlay_precondition', {
          turnId: input.turnId,
          logCtx,
          startedAt,
          overlayResult: {
            ok: false,
            priceLineCount: 0,
            trendlineCount: 0,
            reason: 'overlay_precondition',
          },
          viewport: resolvedViewport,
          expectsDrawings,
        });
      }

      this.ngZone.run(() => {
        if (input.chartViewport) {
          this.patternRecognition.setChartViewport(input.chartViewport);
        }
        const vision = this.patternRichExport.getVisionBaseForTurn(
          input.turnId,
        );
        if (vision) {
          this.patternRecognition.setGeometryResolveContext({
            viewport: vision.viewport,
            candles: vision.candles,
          });
        } else {
          this.patternRecognition.setGeometryResolveContext(null);
        }
        this.patternRecognition.setLatest(input.payload);
      });
      logCtx.overlayGeneration =
        this.patternRecognition.overlayGenerationSignal();

      if (!resolvedViewport) {
        resolvedViewport = resolveViewport();
      }

      if (expectsDrawings) {
        const mapped =
          await this.patternOverlayPaintDriver.paintAndWaitUntilReady(
            drawable,
            PATTERN_PAINT_ACK_TIMEOUT_MS,
          );
        overlayResult = {
          ok: mapped.ok,
          priceLineCount: mapped.priceLineCount,
          trendlineCount: mapped.trendlineCount,
          reason: mapped.reason,
        };
        logPatternTurn(input.turnId, 'step1_overlay', {
          ...logCtx,
          durationMs: Date.now() - startedAt,
          ok: overlayResult.ok,
          priceLines: overlayResult.priceLineCount,
          trendlines: overlayResult.trendlineCount,
          reason: overlayResult.reason ?? null,
        });
        if (!overlayResult.ok) {
          return this.failAtStep(
            'overlay',
            overlayResult.reason ?? 'overlay_failed',
            {
              turnId: input.turnId,
              logCtx,
              startedAt,
              overlayResult,
              viewport: resolvedViewport,
              expectsDrawings,
            },
          );
        }
      } else {
        overlayResult = { ok: true, priceLineCount: 0, trendlineCount: 0 };
        logPatternTurn(input.turnId, 'step1_overlay', {
          ...logCtx,
          durationMs: Date.now() - startedAt,
          ok: true,
          drawable: false,
        });
      }

      logPatternTurn(input.turnId, 'step2_screenshot_start', {
        ...logCtx,
        durationMs: Date.now() - startedAt,
      });
      try {
        const captured = await this.annotatedScreenshot.captureInMainWindow();
        annotatedBuffer = await captured.blob.arrayBuffer();
        annotatedLabel = buildPatternScreenshotLabel(
          input.payload.patterns?.[0],
        );
        logPatternTurn(input.turnId, 'step2_screenshot_ok', {
          ...logCtx,
          durationMs: Date.now() - startedAt,
        });
      } catch (error) {
        reason = error instanceof Error ? error.message : 'screenshot_failed';
        logPatternTurn(input.turnId, 'step2_screenshot_fail', {
          ...logCtx,
          durationMs: Date.now() - startedAt,
          reason,
        });
        return this.failAtStep('screenshot', reason, {
          turnId: input.turnId,
          logCtx,
          startedAt,
          overlayResult,
          viewport: resolvedViewport,
          annotatedBuffer,
          annotatedLabel,
          expectsDrawings,
        });
      }

      return {
        ok: true,
        overlayResult,
        viewport: resolvedViewport,
        annotatedBuffer,
        annotatedLabel,
      };
    } catch {
      return this.failAtStep('overlay', 'handler_error', {
        turnId: input.turnId,
        logCtx,
        startedAt,
        overlayResult: {
          ok: false,
          priceLineCount: 0,
          trendlineCount: 0,
          reason: 'handler_error',
        },
        viewport: resolvedViewport,
        expectsDrawings: true,
      });
    }
  }

  private failAtStep(
    step: 'preflight' | 'overlay' | 'screenshot',
    reason: string,
    params: {
      turnId: number;
      logCtx: Record<string, unknown>;
      startedAt: number;
      overlayResult: PatternOverlaysAppliedResult;
      viewport: ChartViewport | null;
      annotatedBuffer?: ArrayBuffer | null;
      annotatedLabel?: string;
      expectsDrawings?: boolean;
    },
  ): PatternTurnPipelineOutput {
    logPatternTurn(params.turnId, `${step}_fail`, {
      ...params.logCtx,
      durationMs: Date.now() - params.startedAt,
      reason,
    });
    return {
      ok: false,
      reason,
      overlayResult: params.overlayResult,
      viewport: params.viewport,
      annotatedBuffer: params.annotatedBuffer ?? null,
      annotatedLabel: params.annotatedLabel,
    };
  }
}
