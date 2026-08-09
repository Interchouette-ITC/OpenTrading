// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { DetectedPattern } from '../ai/llm-chat.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import type { PatternOverlayGeometry } from '../pattern/pattern-overlay-geometry.util';
import type { PlotRect } from '../pattern/pattern-viewport-pixel.util';
import {
  compositePatternBadgeOnChartBlob,
  resolvePatternBadgeLayout,
  type PatternScreenshotBadge,
} from '../pattern/pattern-screenshot-badge.util';
import { PATTERN_COMPOSITE_WORKER_FACTORY } from './pattern-composite-worker.token';
import type {
  BuildHybridSvgWorkerResult,
  CompositeBadgeWorkerResult,
  PatternCompositeWorkerResponse,
  PatternCompositeWorkerResult,
} from './pattern-composite-worker.types';

export interface BuildHybridSvgInput {
  baseBuffer: ArrayBuffer;
  pattern: DetectedPattern;
  viewport: ChartViewport;
  candles: OhlcCandle[];
  plotRect: PlotRect;
  overlayGeometry: PatternOverlayGeometry;
  width: number;
  height: number;
  skipTitle?: boolean;
  legendItemCount: number;
}

/** Posts pattern composite jobs to a dedicated worker with transferable buffers. */
@Injectable({
  providedIn: 'root',
})
export class PatternCompositeWorkerService {
  private readonly factory = inject(PATTERN_COMPOSITE_WORKER_FACTORY, {
    optional: true,
  });

  private worker: Worker | undefined;
  private nextRequestId = 0;
  private readonly pending = new Map<
    number,
    {
      resolve: (result: PatternCompositeWorkerResult) => void;
      reject: (error: Error) => void;
    }
  >();
  private workerFailed = false;

  /** Builds hybrid svg. */
  async buildHybridSvg(
    input: BuildHybridSvgInput,
  ): Promise<BuildHybridSvgWorkerResult | { ok: false; reason: string }> {
    const baseBuffer = input.baseBuffer.slice(0);
    const result = await this.postMessage(
      {
        type: 'buildHybridSvg',
        baseBuffer,
        pattern: input.pattern,
        viewport: input.viewport,
        candles: input.candles,
        plotRect: input.plotRect,
        overlayGeometry: input.overlayGeometry,
        width: input.width,
        height: input.height,
        skipTitle: input.skipTitle === true,
        legendItemCount: input.legendItemCount,
      },
      [baseBuffer],
    );
    if (!result.ok) {
      return result;
    }
    if (!('svgMarkup' in result)) {
      return { ok: false, reason: 'invalid_hybrid_svg_response' };
    }
    return result;
  }

  /** Composite badge. */
  async compositeBadge(
    blob: Blob,
    badge: PatternScreenshotBadge,
  ): Promise<Blob> {
    if (!badge.name.trim()) {
      return blob;
    }
    if (this.workerFailed || !this.canUseWorker()) {
      return compositePatternBadgeOnChartBlob(blob, badge);
    }
    const bitmap = await createImageBitmap(blob);
    const layout = resolvePatternBadgeLayout(bitmap.width, badge);
    try {
      const result = await this.postMessage(
        {
          type: 'compositeBadge',
          bitmap,
          layout,
          badge,
        },
        [bitmap],
      );
      if (!result.ok || !('pngBuffer' in result)) {
        return compositePatternBadgeOnChartBlob(blob, badge);
      }
      return new Blob([result.pngBuffer], { type: 'image/png' });
    } catch {
      bitmap.close();
      return compositePatternBadgeOnChartBlob(blob, badge);
    }
  }

  private canUseWorker(): boolean {
    return (
      this.factory != null &&
      typeof OffscreenCanvas !== 'undefined' &&
      typeof createImageBitmap !== 'undefined'
    );
  }

  private postMessage(
    payload: Record<string, unknown>,
    transfer: Transferable[] = [],
  ): Promise<PatternCompositeWorkerResult> {
    return new Promise((resolve, reject) => {
      try {
        const worker = this.ensureWorker();
        const requestId = ++this.nextRequestId;
        this.pending.set(requestId, { resolve, reject });
        worker.postMessage({ ...payload, requestId }, transfer);
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  private ensureWorker(): Worker {
    if (this.worker) {
      return this.worker;
    }
    if (!this.factory) {
      this.workerFailed = true;
      throw new Error('pattern_composite_worker_unavailable');
    }
    const worker = this.factory();
    worker.addEventListener('message', (event: MessageEvent) => {
      const data = event.data as PatternCompositeWorkerResponse | undefined;
      if (!data || typeof data.requestId !== 'number') {
        return;
      }
      const slot = this.pending.get(data.requestId);
      if (!slot) {
        return;
      }
      this.pending.delete(data.requestId);
      slot.resolve(data.result);
    });
    worker.addEventListener('error', () => {
      this.workerFailed = true;
      for (const slot of this.pending.values()) {
        slot.reject(new Error('pattern_composite_worker_error'));
      }
      this.pending.clear();
    });
    this.worker = worker;
    return worker;
  }
}

export type { CompositeBadgeWorkerResult };
