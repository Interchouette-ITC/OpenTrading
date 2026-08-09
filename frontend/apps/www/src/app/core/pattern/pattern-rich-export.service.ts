// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import { ChartTimeScaleSyncService } from '../chart/sync/chart-time-scale-sync.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import {
  resolvePatternOverlayGeometryForSnapshot,
  type PatternOverlayGeometry,
} from './pattern-overlay-geometry.util';
import { buildRichPatternScreenshotLabel } from './pattern-screenshot-label.util';
import { resolvePatternRecoChartViewport } from '../chart/sync/chart-viewport.util';
import { logPatternRichExport } from './pattern-rich-export-debug.util';
import { logPatternTurn } from './pattern-turn-debug.util';
import type { PlotRect } from './pattern-viewport-pixel.util';
import { defaultPlotRect } from './pattern-viewport-pixel.util';

const PATTERN_CAPTURE_DEFAULT_WIDTH = 640;
const PATTERN_CAPTURE_DEFAULT_HEIGHT = 360;
import type { ChartViewport } from '../types/chart-viewport.types';
import {
  buildPatternCaptureSnapshot,
  type PatternCaptureSnapshot,
  validatePatternBaseBlob,
  resolveBlobDimensions,
} from './pattern-capture-snapshot.util';
import { SectionScreenshotCaptureService } from '../shell/section-screenshot-capture.service';
import { hybridLegendItemCount } from './pattern-hybrid-svg.util';
import { biasFromString } from './pattern-svg-builder.util';
import type { PatternScreenshotMimeType } from './pattern-screenshot-payload.util';
import { patternScreenshotFromSvgMarkup } from './pattern-screenshot-display.util';
import { PatternCompositeWorkerService } from '../workers/pattern-composite-worker.service';

export type PatternRichExportResult =
  | {
      ok: true;
      payload: import('../ai/conversation.service').PatternScreenshotPayload;
      svgMarkup: string;
      label: string;
      mimeType: PatternScreenshotMimeType;
    }
  | { ok: false; reason: string };

export interface RichCompositeInput {
  baseBlob: Blob;
  pattern: DetectedPattern;
  viewport: ChartViewport;
  candles?: OhlcCandle[];
  plotRect?: PlotRect | null;
  imageWidth?: number;
  imageHeight?: number;
  turnId?: number;
  skipTitle?: boolean;
  overlayGeometry?: PatternOverlayGeometry;
}

function hasViewportBarSpan(
  viewport: ChartViewport | null | undefined,
): viewport is ChartViewport {
  return (
    viewport != null &&
    typeof viewport.bar_count === 'number' &&
    viewport.bar_count > 0
  );
}

/** Builds rich pattern export captures and vision-base snapshots per turn. */
@Injectable({
  providedIn: 'root',
})
export class PatternRichExportService {
  private readonly ohlcLoad = inject(CenterOhlcLoadService);
  private readonly layoutService = inject(CenterSectionsLayoutService);
  private readonly chartTimeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly sectionScreenshotCapture = inject(
    SectionScreenshotCaptureService,
  );
  private readonly patternCompositeWorker = inject(
    PatternCompositeWorkerService,
  );

  private readonly visionBaseByTurn = new Map<number, PatternCaptureSnapshot>();

  /** Stores frozen send-time chart capture for a pattern turn. */
  setVisionBaseForTurn(turnId: number, snapshot: PatternCaptureSnapshot): void {
    this.visionBaseByTurn.set(turnId, snapshot);
    logPatternRichExport('vision_base_stored', {
      turnId,
      baseBytes: snapshot.blob.size,
      width: snapshot.width,
      height: snapshot.height,
    });
  }

  /** Builds and stores a vision base from a captured PNG blob. */
  async storeVisionBaseFromCapture(
    turnId: number,
    blob: Blob,
    viewport?: ChartViewport | null,
  ): Promise<void> {
    const resolvedViewport =
      viewport != null && hasViewportBarSpan(viewport)
        ? viewport
        : (this.patternRecognition.getChartViewport() ??
          resolvePatternRecoChartViewport(
            this.layoutService.patternRecoSectionId(),
            this.ohlcLoad.data().candles,
            this.chartTimeScaleSync,
          ));
    if (!hasViewportBarSpan(resolvedViewport)) {
      logPatternRichExport('vision_base_skip', {
        turnId,
        reason: 'no_chart_viewport',
      });
      throw new Error('no_chart_viewport');
    }
    const dims = await resolveBlobDimensions(blob);
    const plotRect =
      this.sectionScreenshotCapture.measurePatternRecoPlotRect(
        dims.width,
        dims.height,
      ) ?? defaultPlotRect(dims.width, dims.height);
    const candles = [...this.ohlcLoad.data().candles];
    if (candles.length === 0) {
      logPatternRichExport('vision_base_skip', {
        turnId,
        reason: 'no_candles',
      });
      throw new Error('no_candles');
    }
    this.setVisionBaseForTurn(
      turnId,
      buildPatternCaptureSnapshot(
        blob,
        resolvedViewport,
        plotRect,
        dims.width,
        dims.height,
        candles,
      ),
    );
  }

  /** Clears vision base for turn. */
  clearVisionBaseForTurn(turnId: number): void {
    this.visionBaseByTurn.delete(turnId);
  }

  /** Clears all vision bases. */
  clearAllVisionBases(): void {
    this.visionBaseByTurn.clear();
  }

  /** Returns frozen send-time capture for a turn, if stored. */
  getVisionBaseForTurn(turnId: number): PatternCaptureSnapshot | undefined {
    return this.visionBaseByTurn.get(turnId);
  }

  /** Builds hybrid SVG from the stored turn screenshot. */
  async buildRichCardFromVisionBase(
    turnId: number,
    pattern: DetectedPattern,
  ): Promise<PatternRichExportResult> {
    const vision = this.visionBaseByTurn.get(turnId);
    if (!vision) {
      const reason = 'no_vision_base';
      logPatternRichExport('composite_aborted', { reason, turnId });
      logPatternTurn(turnId, 'rich_composite', { ok: false, reason });
      return { ok: false, reason };
    }
    const resolvedViewport = vision.viewport;
    const candles = vision.candles;
    if (candles.length === 0) {
      const reason = 'no_candles';
      logPatternRichExport('composite_aborted', { reason, turnId });
      logPatternTurn(turnId, 'rich_composite', { ok: false, reason });
      return { ok: false, reason };
    }
    const overlayGeometry = resolvePatternOverlayGeometryForSnapshot(
      pattern,
      vision,
    );
    logPatternRichExport('composite_start', {
      patternId: pattern.id,
      patternName: pattern.name,
      turnId,
      base_source: 'vision_base',
      baseBytes: vision.blob.size,
      outputFormat: 'image/svg+xml',
      trendlineCount: overlayGeometry.paintableTrendlines.length,
    });
    return this.compositeFromInput({
      baseBlob: vision.blob,
      pattern,
      viewport: resolvedViewport,
      plotRect: vision.plotRect,
      candles,
      imageWidth: vision.width,
      imageHeight: vision.height,
      turnId,
      skipTitle: false,
      overlayGeometry,
    });
  }

  /** Builds a hybrid SVG rich card from self-contained inputs. */
  async compositeFromInput(
    input: RichCompositeInput,
  ): Promise<PatternRichExportResult> {
    const { baseBlob, pattern, viewport } = input;
    const ohlc = input.candles ?? [];
    if (!hasViewportBarSpan(viewport)) {
      const reason = 'no_chart_viewport';
      logPatternRichExport('composite_aborted', { reason });
      return { ok: false, reason };
    }
    if (!(await validatePatternBaseBlob(baseBlob))) {
      const reason = 'base_image_empty';
      logPatternRichExport('composite_aborted', {
        reason,
        baseBytes: baseBlob.size,
      });
      if (input.turnId != null) {
        logPatternTurn(input.turnId, 'rich_composite', {
          ok: false,
          reason,
          baseBytes: baseBlob.size,
        });
      }
      return { ok: false, reason };
    }
    if (ohlc.length === 0) {
      logPatternRichExport('composite_aborted', { reason: 'no_candles' });
      if (input.turnId != null) {
        logPatternTurn(input.turnId, 'rich_composite', {
          ok: false,
          reason: 'no_candles',
          candleCount: 0,
        });
      }
      return { ok: false, reason: 'no_candles' };
    }
    logPatternRichExport('composite_start', {
      patternId: pattern.id,
      patternName: pattern.name,
      viewport,
      candleCount: ohlc.length,
      baseBytes: baseBlob.size,
      outputFormat: 'image/svg+xml',
    });
    const dims =
      input.imageWidth != null && input.imageHeight != null
        ? { width: input.imageWidth, height: input.imageHeight }
        : await resolveBlobDimensions(baseBlob);
    const width = dims.width;
    const height = dims.height;
    const plotRect =
      input.plotRect ??
      this.sectionScreenshotCapture.measurePatternRecoPlotRect(width, height) ??
      defaultPlotRect(width, height);
    if (input.turnId != null) {
      logPatternTurn(input.turnId, 'rich_composite', {
        candleCount: ohlc.length,
        plotRect,
        width,
        height,
      });
    }
    const overlayGeometry =
      input.overlayGeometry ??
      resolvePatternOverlayGeometryForSnapshot(pattern, {
        blob: baseBlob,
        viewport,
        plotRect:
          input.plotRect ??
          defaultPlotRect(
            input.imageWidth ?? PATTERN_CAPTURE_DEFAULT_WIDTH,
            input.imageHeight ?? PATTERN_CAPTURE_DEFAULT_HEIGHT,
          ),
        width: input.imageWidth ?? PATTERN_CAPTURE_DEFAULT_WIDTH,
        height: input.imageHeight ?? PATTERN_CAPTURE_DEFAULT_HEIGHT,
        candles: ohlc,
      });
    try {
      const workerResult = await this.patternCompositeWorker.buildHybridSvg({
        baseBuffer: await baseBlob.arrayBuffer(),
        pattern,
        viewport,
        candles: ohlc,
        plotRect,
        overlayGeometry,
        width,
        height,
        skipTitle: input.skipTitle === true,
        legendItemCount: hybridLegendItemCount(biasFromString(pattern.bias)),
      });
      if (!workerResult.ok) {
        const reason = workerResult.reason;
        logPatternRichExport('composite_aborted', { reason });
        if (input.turnId != null) {
          logPatternTurn(input.turnId, 'rich_composite', { ok: false, reason });
        }
        return { ok: false, reason };
      }
      const label = buildRichPatternScreenshotLabel(pattern);
      const payload = patternScreenshotFromSvgMarkup(
        label,
        workerResult.svgMarkup,
        workerResult.width,
        workerResult.height,
      );
      logPatternRichExport('composite_ok', {
        label,
        width: workerResult.width,
        height: workerResult.height,
        mimeType: 'image/svg+xml',
        base_source: input.turnId != null ? 'vision_base' : undefined,
      });
      return {
        ok: true,
        payload,
        svgMarkup: workerResult.svgMarkup,
        label,
        mimeType: 'image/svg+xml',
      };
    } catch (error) {
      const reason = 'hybrid_svg_worker_failed';
      logPatternRichExport('composite_aborted', {
        reason,
        error: error instanceof Error ? error.message : String(error),
      });
      return { ok: false, reason };
    }
  }
}
