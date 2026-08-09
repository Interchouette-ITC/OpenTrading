// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { inject, Injectable } from '@angular/core';
import { ScreenshotCrossWindowService } from '../shell/screenshot-cross-window.service';
import { SectionScreenshotCaptureService } from '../shell/section-screenshot-capture.service';
import type { ScreenshotImage } from '../shell/screenshot.service';
import type { PatternScreenshotPayload } from '../ai/conversation.service';
import { capturePatternRecoAfterPaint } from './pattern-annotated-capture.util';
import { patternScreenshotPayloadFromImage } from './pattern-screenshot-payload.util';

/**
 * Injected capture steps own their single flush on the window that holds the
 * chart canvas. The orchestrator does not flush; cross-window RPC flushes once
 * on the canvas owner.
 */

export interface AnnotatedScreenshotRequest {
  label: string;
  inView: boolean;
  drawable: { overlays: number; trendlines: number };
  paint: () => Promise<{ ok: boolean; reason?: string }>;
  capture: () => Promise<ScreenshotImage>;
}

export interface AnnotatedScreenshotRunOptions {
  includeBuffer?: boolean;
}

export interface AnnotatedScreenshotResult {
  ok: boolean;
  reason?: string;
  image?: ScreenshotImage;
  payload?: PatternScreenshotPayload;
  buffer?: ArrayBuffer;
}

/**
 * Paints overlays on the plan + pattern reco chart, then captures the annotated
 * canvas once. Paint and capture are injected per call so plan and pattern turns
 * share one ordering (preflight, paint ACK, single flush + capture, payload).
 */
@Injectable({
  providedIn: 'root',
})
export class PatternAnnotatedScreenshotService {
  private readonly sectionScreenshotCapture = inject(
    SectionScreenshotCaptureService,
  );
  private readonly screenshotCrossWindow = inject(ScreenshotCrossWindowService);

  /** Flushes then captures the pattern reco section on the main window. */
  captureInMainWindow(): Promise<ScreenshotImage> {
    return capturePatternRecoAfterPaint(() =>
      this.sectionScreenshotCapture.capturePatternRecoSectionInView(),
    );
  }

  /** Captures for the chat window: local (main) or cross-window RPC (popup). */
  captureForChatWindow(): Promise<ScreenshotImage> {
    return this.screenshotCrossWindow.capturePatternRecoAnnotated();
  }

  /** Runs . */
  async run(
    request: AnnotatedScreenshotRequest,
    options: AnnotatedScreenshotRunOptions = {},
  ): Promise<AnnotatedScreenshotResult> {
    if (!request.inView) {
      return { ok: false, reason: 'not_in_view' };
    }
    const expectsDrawings =
      request.drawable.overlays > 0 || request.drawable.trendlines > 0;
    if (!expectsDrawings) {
      return { ok: true };
    }

    const painted = await request.paint();
    if (!painted.ok) {
      return { ok: false, reason: painted.reason ?? 'overlay_failed' };
    }

    let image: ScreenshotImage;
    try {
      image = await request.capture();
    } catch (error) {
      return {
        ok: false,
        reason: error instanceof Error ? error.message : 'screenshot_failed',
      };
    }

    const payload = await patternScreenshotPayloadFromImage(
      request.label,
      image,
    );
    const buffer = options.includeBuffer
      ? await image.blob.arrayBuffer()
      : undefined;
    return { ok: true, image, payload, buffer };
  }
}
