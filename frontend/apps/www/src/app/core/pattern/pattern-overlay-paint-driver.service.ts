// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { inject, Injectable, NgZone } from '@angular/core';
import {
  PatternRecognitionService,
  type OverlayPaintResult,
} from './pattern-recognition.service';
import { PatternRecoChartShellService } from './pattern-reco-chart-shell.service';
import {
  PATTERN_PAINT_ACK_TIMEOUT_MS,
  PAINT_ATTEMPT_ACK_TIMEOUT_MS,
  flushPatternOverlayPaintFrames,
  overlayResultFromPaint,
} from './pattern-chart-ready.util';

/** Imperative flush hook registered by the pattern-reco price chart. */
export type PatternOverlayFlushPaint = () => void;

/** Triggers pattern overlay paint on the chart and waits for an explicit ACK. */
@Injectable({
  providedIn: 'root',
})
export class PatternOverlayPaintDriver {
  private readonly ngZone = inject(NgZone);
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly chartShell = inject(PatternRecoChartShellService);
  private flushPaintFn: PatternOverlayFlushPaint | null = null;

  /** Registers the chart flush callback; only one active registration is kept. */
  registerFlushPaint(fn: PatternOverlayFlushPaint): void {
    this.flushPaintFn = fn;
  }

  /** Clears the registered flush callback. */
  unregisterFlushPaint(): void {
    this.flushPaintFn = null;
  }

  /** Runs the registered chart paint synchronously inside the Angular zone. */
  flushPaint(): void {
    const fn = this.flushPaintFn;
    if (!fn) {
      return;
    }
    this.ngZone.run(() => {
      fn();
    });
  }

  /**
   * Retries paint until the chart shell can accept overlays, then flushes and
   * waits for an ACK matching the drawable counts. Returns as soon as overlays
   * are applied, or the last failure once the deadline elapses. When nothing is
   * drawable, resolves immediately as success.
   */
  async paintAndWaitUntilReady(
    drawable: { overlays: number; trendlines: number },
    timeoutMs = PATTERN_PAINT_ACK_TIMEOUT_MS,
  ): Promise<OverlayPaintResult> {
    if (drawable.overlays + drawable.trendlines === 0) {
      return { ok: true, priceLineCount: 0, trendlineCount: 0 };
    }
    const deadline = Date.now() + timeoutMs;
    let last: OverlayPaintResult = {
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'chart_not_ready',
    };
    while (Date.now() < deadline) {
      if (!this.chartShell.hasActiveShell()) {
        await flushPatternOverlayPaintFrames();
        continue;
      }
      const remaining = Math.max(1, deadline - Date.now());
      const ack = this.patternRecognition.awaitOverlayPaint(
        Math.min(PAINT_ATTEMPT_ACK_TIMEOUT_MS, remaining),
      );
      this.flushPaint();
      const mapped = overlayResultFromPaint(await ack, drawable);
      if (mapped.ok) {
        return mapped;
      }
      last = mapped;
      await flushPatternOverlayPaintFrames();
    }
    return last;
  }
}
