// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ApplicationRef, inject, Injectable, NgZone } from '@angular/core';
import {
  ScreenshotService,
  type ScreenshotImage,
  type ScreenshotOrigin,
} from './screenshot.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import {
  ChartTimeScaleSyncService,
  type LogicalRange,
} from '../chart/sync/chart-time-scale-sync.service';
import { SectionScreenshotCaptureService } from './section-screenshot-capture.service';
import { ScreenshotListUiService } from './screenshot-list-ui.service';
import { PatternRecognitionService } from '../pattern/pattern-recognition.service';
import { PatternOverlayPaintDriver } from '../pattern/pattern-overlay-paint-driver.service';
import { capturePatternRecoAfterPaint } from '../pattern/pattern-annotated-capture.util';
import { flushPatternOverlayPaintFrames } from '../pattern/pattern-chart-ready.util';
import {
  acceptsPostMessageOrigin,
  postMessageTargetOrigin,
} from '../constants/api.constants';

const MESSAGE_TYPE = 'screenshot-sync';
const REQUEST_SCREENSHOTS = 'REQUEST_SCREENSHOTS';
const SCREENSHOTS_DATA = 'SCREENSHOTS_DATA';
const SCREENSHOTS_PUSH = 'SCREENSHOTS_PUSH';
const PUSH_TO_OPENER = 'PUSH_TO_OPENER';
const REQUEST_VISIBLE_RANGE = 'REQUEST_VISIBLE_RANGE';
const VISIBLE_RANGE = 'VISIBLE_RANGE';
const REQUEST_CAPTURE_SECTION = 'REQUEST_CAPTURE_SECTION';
const CAPTURE_SECTION_RESULT = 'CAPTURE_SECTION_RESULT';
const OPEN_SCREENSHOT_LIST = 'OPEN_SCREENSHOT_LIST';

const CAPTURE_SECTION_TIMEOUT_MS = 5000;

interface ScreenshotPayload {
  label: string;
  buffer: ArrayBuffer;
  origin?: ScreenshotOrigin;
  chartType?: string;
  timeframe?: string;
  symbol?: string;
  exchange_id?: number;
  chartViewport?: ChartViewport;
}

interface CaptureSectionPending {
  requestId: number;
  resolve: (image: ScreenshotImage) => void;
  reject: (err: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

function isPayload(msg: unknown): msg is { type: string; kind: string } {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    'type' in msg &&
    (msg as { type: string }).type === MESSAGE_TYPE &&
    'kind' in msg
  );
}

function payloadToImage(p: ScreenshotPayload): ScreenshotImage {
  return {
    label: typeof p.label === 'string' ? p.label : 'image',
    blob: new Blob([p.buffer], { type: 'image/png' }),
    origin:
      p.origin === 'from data' ? ('from data' as const) : ('in view' as const),
    chartType: p.chartType,
    timeframe: p.timeframe,
    symbol: p.symbol,
    exchange_id: p.exchange_id,
    chartViewport: p.chartViewport,
  };
}

/** Keeps ScreenshotService in sync between opener and this window via postMessage (REQUEST_SCREENSHOTS / SCREENSHOTS_DATA). */
@Injectable({
  providedIn: 'root',
})
export class ScreenshotCrossWindowService {
  private readonly screenshotService = inject(ScreenshotService);
  private readonly chartTimeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly sectionScreenshotCapture = inject(
    SectionScreenshotCaptureService,
  );
  private readonly screenshotListUi = inject(ScreenshotListUiService);
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly patternOverlayPaintDriver = inject(
    PatternOverlayPaintDriver,
  );
  private readonly ngZone = inject(NgZone);
  private readonly appRef = inject(ApplicationRef);

  private readonly isPopup = typeof window !== 'undefined' && !!window.opener;
  private popupRef: Window | null = null;
  private messageHandler = (event: MessageEvent): void =>
    this.handleMessage(event);
  private focusHandler = (): void => {
    this.requestFromOpener();
  };
  private pendingResolve: (() => void) | null = null;
  private pendingResolveVisibleRange:
    | ((range: LogicalRange | null) => void)
    | null = null;
  private nextCaptureRequestId = 0;
  private readonly pendingCaptureSections = new Map<
    number,
    CaptureSectionPending
  >();

  /** Constructs the instance. */
  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('message', this.messageHandler);
    if (this.isPopup) {
      this.requestFromOpener();
      window.addEventListener('focus', this.focusHandler);
    }
  }

  /** Stores the given window as the target for sendImagesTo when capture completes. */
  setPopupRef(w: Window | null): void {
    this.popupRef = w;
  }

  /** If this window has opener, sends REQUEST_SCREENSHOTS; returns a promise that resolves when SCREENSHOTS_DATA is received or after 2s. No-op when no opener. */
  refreshFromMain(): Promise<void> {
    if (!this.isPopup) return Promise.resolve();
    return new Promise((resolve) => {
      this.pendingResolve = resolve;
      this.requestFromOpener();
      setTimeout(() => {
        if (this.pendingResolve) {
          this.pendingResolve = null;
          resolve();
        }
      }, 2000);
    });
  }

  /**
   * Captures the Pattern reco section after overlays are painted (plan/reco turn).
   * Does not reset overlay state or painted lines.
   */
  capturePatternRecoAnnotated(): Promise<ScreenshotImage> {
    return this.capturePatternRecoSection({ cleanBeforeCapture: false });
  }

  /**
   * Captures a clean Pattern reco chart for LLM vision at send time (resets overlays first).
   */
  capturePatternRecoForSend(): Promise<ScreenshotImage> {
    return this.capturePatternRecoSection({ cleanBeforeCapture: true });
  }

  private capturePatternRecoSection(options: {
    cleanBeforeCapture: boolean;
  }): Promise<ScreenshotImage> {
    if (!this.isPopup) {
      return this.capturePatternRecoSectionLocally(options.cleanBeforeCapture);
    }
    const requestId = ++this.nextCaptureRequestId;
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        const pending = this.pendingCaptureSections.get(requestId);
        if (!pending) {
          return;
        }
        this.pendingCaptureSections.delete(requestId);
        pending.reject(new Error('Pattern reco capture timed out'));
      }, CAPTURE_SECTION_TIMEOUT_MS);
      this.pendingCaptureSections.set(requestId, {
        requestId,
        resolve,
        reject,
        timeoutId,
      });
      try {
        if (window.opener?.closed) {
          this.clearCapturePending(requestId);
          reject(new Error('Main chart window is not available'));
          return;
        }
        window.opener?.postMessage(
          {
            type: MESSAGE_TYPE,
            kind: REQUEST_CAPTURE_SECTION,
            chartType: 'patternReco',
            requestId,
            cleanBeforeCapture: options.cleanBeforeCapture,
          },
          postMessageTargetOrigin(),
        );
      } catch {
        this.clearCapturePending(requestId);
        reject(new Error('Could not request Pattern reco capture'));
      }
    });
  }

  private async capturePatternRecoSectionLocally(
    cleanBeforeCapture: boolean,
  ): Promise<ScreenshotImage> {
    if (cleanBeforeCapture) {
      await this.resetPatternRecoChartBeforeCapture();
    }
    return capturePatternRecoAfterPaint(() =>
      this.sectionScreenshotCapture.capturePatternRecoSectionInView(),
    );
  }

  /** Clears overlay state and painted lines before a send-time pattern-reco screenshot. */
  private async resetPatternRecoChartBeforeCapture(): Promise<void> {
    this.ngZone.run(() => {
      this.patternRecognition.clear();
      this.patternOverlayPaintDriver.flushPaint();
    });
    await flushPatternOverlayPaintFrames();
  }

  /**
   * If this window has opener, requests the main window's visible chart time range; returns a promise that resolves with the range or null after 800ms.
   */
  requestVisibleRangeFromOpener(): Promise<LogicalRange | null> {
    if (!this.isPopup) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.pendingResolveVisibleRange = resolve;
      try {
        if (window.opener?.closed) {
          this.pendingResolveVisibleRange = null;
          resolve(null);
          return;
        }
        window.opener?.postMessage(
          { type: MESSAGE_TYPE, kind: REQUEST_VISIBLE_RANGE },
          postMessageTargetOrigin(),
        );
      } catch {
        this.pendingResolveVisibleRange = null;
        resolve(null);
        return;
      }
      setTimeout(() => {
        if (this.pendingResolveVisibleRange) {
          this.pendingResolveVisibleRange(null);
          this.pendingResolveVisibleRange = null;
        }
      }, 800);
    });
  }

  /** Sends current getStoredImages() to the stored target window via postMessage with transfer. When called from popup, pushes to opener instead. */
  pushToPopup(): void {
    if (this.isPopup) {
      this.pushToMain();
      return;
    }
    if (!this.popupRef) return;
    try {
      if (this.popupRef.closed) {
        this.popupRef = null;
        return;
      }
    } catch {
      this.popupRef = null;
      return;
    }
    void this.sendImagesTo(this.popupRef, SCREENSHOTS_PUSH);
  }

  /** Nudges the chat popup to open its screenshot carousel strip. No-op when popup is not registered. */
  openScreenshotListInPopup(): void {
    if (this.isPopup) {
      this.screenshotListUi.requestOpen();
      return;
    }
    const target = this.popupRef;
    if (!target) return;
    try {
      if (target.closed) {
        this.popupRef = null;
        return;
      }
      target.postMessage(
        { type: MESSAGE_TYPE, kind: OPEN_SCREENSHOT_LIST },
        postMessageTargetOrigin(),
      );
    } catch {
      // popup closed or origin mismatch
    }
  }

  /** When this window is a popup, sends current getStoredImages() to opener so main stays in sync. No-op when not a popup. */
  pushToMain(): void {
    if (!this.isPopup || !window.opener) return;
    try {
      if (window.opener.closed) return;
    } catch {
      return;
    }
    void this.sendImagesTo(window.opener, PUSH_TO_OPENER);
  }

  private handleMessage(event: MessageEvent): void {
    if (event.source === window || !isPayload(event.data)) return;
    if (!acceptsPostMessageOrigin(event.origin)) return;
    const kind = (event.data as { kind: string }).kind;
    if (this.isPopup && kind === SCREENSHOTS_PUSH) {
      const payload = event.data as unknown as { images?: ScreenshotPayload[] };
      const list = Array.isArray(payload.images) ? payload.images : [];
      const images = list
        .filter((p): p is ScreenshotPayload => p?.buffer instanceof ArrayBuffer)
        .map((p) => payloadToImage(p));
      this.ngZone.run(() => {
        this.screenshotService.setStoredImages(images);
        this.screenshotListUi.requestOpen();
        this.appRef.tick();
      });
      return;
    }
    if (this.isPopup && kind === OPEN_SCREENSHOT_LIST) {
      this.ngZone.run(() => {
        this.screenshotListUi.requestOpen();
        this.appRef.tick();
      });
      return;
    }
    if (this.isPopup && kind === SCREENSHOTS_DATA) {
      const payload = event.data as unknown as { images?: ScreenshotPayload[] };
      const list = Array.isArray(payload.images) ? payload.images : [];
      const images = list
        .filter((p): p is ScreenshotPayload => p?.buffer instanceof ArrayBuffer)
        .map((p) => payloadToImage(p));
      this.ngZone.run(() => {
        this.applyPulledImages(images);
        if (this.pendingResolve) {
          this.pendingResolve();
          this.pendingResolve = null;
        }
        this.appRef.tick();
      });
      return;
    }
    if (!this.isPopup && kind === PUSH_TO_OPENER && event.source) {
      const payload = event.data as unknown as { images?: ScreenshotPayload[] };
      const list = Array.isArray(payload.images) ? payload.images : [];
      const images = list
        .filter((p): p is ScreenshotPayload => p?.buffer instanceof ArrayBuffer)
        .map((p) => payloadToImage(p));
      this.ngZone.run(() => {
        this.screenshotService.setStoredImages(images);
        this.appRef.tick();
      });
      return;
    }
    if (this.isPopup && kind === CAPTURE_SECTION_RESULT) {
      const data = event.data as unknown as {
        requestId?: number;
        image?: ScreenshotPayload;
        error?: string;
      };
      const requestId =
        typeof data.requestId === 'number' ? data.requestId : null;
      if (requestId == null) {
        return;
      }
      const pending = this.pendingCaptureSections.get(requestId);
      if (!pending) {
        return;
      }
      this.clearCapturePending(requestId);
      if (typeof data.error === 'string' && data.error.length > 0) {
        this.ngZone.run(() => pending.reject(new Error(data.error)));
        return;
      }
      const imgPayload = data.image;
      if (imgPayload?.buffer instanceof ArrayBuffer) {
        this.ngZone.run(() => pending.resolve(payloadToImage(imgPayload)));
      } else {
        this.ngZone.run(() =>
          pending.reject(new Error('Pattern reco capture returned no image')),
        );
      }
      return;
    }
    if (
      this.isPopup &&
      kind === VISIBLE_RANGE &&
      event.data &&
      'range' in (event.data as object)
    ) {
      const payload = event.data as unknown as { range: LogicalRange | null };
      const range = payload.range;
      const resolve = this.pendingResolveVisibleRange;
      this.pendingResolveVisibleRange = null;
      if (
        range &&
        typeof range.from === 'number' &&
        typeof range.to === 'number' &&
        Number.isFinite(range.from) &&
        Number.isFinite(range.to)
      ) {
        this.ngZone.run(() => resolve?.(range));
      } else {
        this.ngZone.run(() => resolve?.(null));
      }
      return;
    }
    if (!this.isPopup && kind === REQUEST_SCREENSHOTS && event.source) {
      const target = event.source as Window;
      this.popupRef = target;
      this.sendImagesTo(target);
      return;
    }
    if (!this.isPopup && kind === REQUEST_CAPTURE_SECTION && event.source) {
      const target = event.source as Window;
      const data = event.data as {
        chartType?: string;
        requestId?: number;
        cleanBeforeCapture?: boolean;
      };
      void this.handleCaptureSectionRequest(
        target,
        data.chartType,
        data.requestId,
        data.cleanBeforeCapture === true,
      );
      return;
    }
    if (!this.isPopup && kind === REQUEST_VISIBLE_RANGE && event.source) {
      const range = this.chartTimeScaleSync.getVisibleLogicalRange();
      const target = event.source as Window;
      try {
        target.postMessage(
          { type: MESSAGE_TYPE, kind: VISIBLE_RANGE, range },
          postMessageTargetOrigin(),
        );
      } catch {
        // target closed or origin mismatch
      }
    }
  }

  private async handleCaptureSectionRequest(
    target: Window,
    chartType: string | undefined,
    requestId?: number,
    cleanBeforeCapture = false,
  ): Promise<void> {
    const sendError = (message: string): void => {
      try {
        target.postMessage(
          {
            type: MESSAGE_TYPE,
            kind: CAPTURE_SECTION_RESULT,
            requestId,
            error: message,
          },
          postMessageTargetOrigin(),
        );
      } catch {
        // target closed
      }
    };
    if (chartType !== 'patternReco') {
      sendError('Unsupported section capture type');
      return;
    }
    try {
      const image =
        await this.capturePatternRecoSectionLocally(cleanBeforeCapture);
      const buffer = await image.blob.arrayBuffer();
      const payload: ScreenshotPayload = {
        label: image.label,
        buffer,
        origin: image.origin,
        chartType: image.chartType,
        timeframe: image.timeframe,
        symbol: image.symbol,
        exchange_id: image.exchange_id,
        chartViewport: image.chartViewport,
      };
      try {
        target.postMessage(
          {
            type: MESSAGE_TYPE,
            kind: CAPTURE_SECTION_RESULT,
            requestId,
            image: payload,
          },
          postMessageTargetOrigin(),
          [buffer],
        );
      } catch {
        sendError('Could not send Pattern reco capture to chat window');
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Pattern reco capture failed';
      sendError(message);
    }
  }

  private clearCapturePending(requestId: number): void {
    const pending = this.pendingCaptureSections.get(requestId);
    if (!pending) {
      return;
    }
    clearTimeout(pending.timeoutId);
    this.pendingCaptureSections.delete(requestId);
  }

  private applyPulledImages(images: ScreenshotImage[]): void {
    this.screenshotService.setStoredImages(images);
  }

  private async sendImagesTo(
    target: Window,
    kind: string = SCREENSHOTS_DATA,
  ): Promise<void> {
    const images = this.screenshotService.getStoredImages();
    const payloads: ScreenshotPayload[] = [];
    const transfer: ArrayBuffer[] = [];
    for (const img of images) {
      const buffer = await img.blob.arrayBuffer();
      payloads.push({
        label: img.label,
        buffer,
        origin: img.origin,
        chartType: img.chartType,
        timeframe: img.timeframe,
        symbol: img.symbol,
        exchange_id: img.exchange_id,
      });
      transfer.push(buffer);
    }
    try {
      target.postMessage(
        { type: MESSAGE_TYPE, kind, images: payloads },
        postMessageTargetOrigin(),
        transfer,
      );
    } catch {
      // postMessage failed (target closed or origin mismatch)
    }
  }

  private requestFromOpener(): void {
    if (!window.opener) return;
    try {
      if (window.opener.closed) return;
      window.opener.postMessage(
        { type: MESSAGE_TYPE, kind: REQUEST_SCREENSHOTS },
        postMessageTargetOrigin(),
      );
    } catch {
      // postMessage failed (opener closed or origin mismatch)
    }
  }
}
