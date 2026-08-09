// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { inject, Injectable, NgZone } from '@angular/core';
import type { TradingPlanPayload } from '../ai/conversation.service';
import type { PatternPayload } from '../ai/llm-chat.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { ChartTimeScaleSyncService } from '../chart/sync/chart-time-scale-sync.service';
import { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import { ScreenshotService } from '../shell/screenshot.service';
import { PatternOverlayPaintDriver } from './pattern-overlay-paint-driver.service';
import { PatternTurnPipelineService } from './pattern-turn-pipeline.service';
import { PatternRichExportService } from './pattern-rich-export.service';
import {
  PATTERN_IN_VIEW_REQUEST_TIMEOUT_MS,
  PATTERN_PAINT_ACK_TIMEOUT_MS,
  PATTERN_STORE_VISION_BASE_TIMEOUT_MS,
  PATTERN_TRADING_PLAN_APPLY_TIMEOUT_MS,
  PATTERN_TURN_RPC_TIMEOUT_MS,
  PATTERN_VIEWPORT_REQUEST_TIMEOUT_MS,
} from './pattern-chart-ready.util';
import { resolvePatternRecoChartViewport } from '../chart/sync/chart-viewport.util';
import { isPlanPatternRecoSectionInViewLocally } from './plan-pattern-reco-section.util';
import { logPatternTurn } from './pattern-turn-debug.util';
import type { ChartViewport } from '../types/chart-viewport.types';
import {
  acceptsPostMessageOrigin,
  postMessageTargetOrigin,
} from '../constants/api.constants';

const MESSAGE_TYPE = 'screenshot-sync';
const PATTERN_CLEAR = 'PATTERN_CLEAR';
const PATTERN_OVERLAYS_APPLIED = 'PATTERN_OVERLAYS_APPLIED';
const TRADING_PLAN_OVERLAY = 'TRADING_PLAN_OVERLAY';
const PATTERN_RECO_IN_VIEW = 'PATTERN_RECO_IN_VIEW';
const PATTERN_RECO_IN_VIEW_REPLY = 'PATTERN_RECO_IN_VIEW_REPLY';
const GET_CHART_VIEWPORT = 'GET_CHART_VIEWPORT';
const CHART_VIEWPORT = 'CHART_VIEWPORT';
const PATTERN_TURN_APPLY = 'PATTERN_TURN_APPLY';
const PATTERN_TURN_APPLY_RESULT = 'PATTERN_TURN_APPLY_RESULT';
const STORE_VISION_BASE = 'STORE_VISION_BASE';
const STORE_VISION_BASE_RESULT = 'STORE_VISION_BASE_RESULT';
const CLEAR_VISION_BASES = 'CLEAR_VISION_BASES';

const DEFAULT_APPLY_TIMEOUT_MS = PATTERN_TRADING_PLAN_APPLY_TIMEOUT_MS;
const STORE_VISION_BASE_TIMEOUT_MS = PATTERN_STORE_VISION_BASE_TIMEOUT_MS;
const DEFAULT_PATTERN_TURN_TIMEOUT_MS = PATTERN_TURN_RPC_TIMEOUT_MS;
const VIEWPORT_REQUEST_TIMEOUT_MS = PATTERN_VIEWPORT_REQUEST_TIMEOUT_MS;
const IN_VIEW_REQUEST_TIMEOUT_MS = PATTERN_IN_VIEW_REQUEST_TIMEOUT_MS;

export interface PatternOverlaysAppliedResult {
  ok: boolean;
  priceLineCount: number;
  trendlineCount: number;
  reason?: string;
}

export interface PatternTurnApplyResult {
  ok: boolean;
  reason?: string;
  overlayResult: PatternOverlaysAppliedResult;
  viewport: ChartViewport | null;
  annotatedLabel?: string;
  annotatedBuffer?: ArrayBuffer;
  /** UTF-8 SVG markup transferred from main (preferred over richDataUrl). */
  richSvgBuffer?: ArrayBuffer;
  richSvgMarkup?: string;
  richWidth?: number;
  richHeight?: number;
  richDataUrl?: string;
  richLabel?: string;
}

interface TradingPlanOverlayMessage {
  type: string;
  kind: typeof TRADING_PLAN_OVERLAY;
  requestId: number;
  plan: TradingPlanPayload;
}

interface PatternClearMessage {
  type: string;
  kind: typeof PATTERN_CLEAR;
}

interface PatternOverlaysAppliedMessage {
  type: string;
  kind: typeof PATTERN_OVERLAYS_APPLIED;
  requestId: number;
  ok: boolean;
  priceLineCount: number;
  trendlineCount: number;
  reason?: string;
}

interface GetChartViewportMessage {
  type: string;
  kind: typeof GET_CHART_VIEWPORT;
  requestId: number;
}

interface ChartViewportReplyMessage {
  type: string;
  kind: typeof CHART_VIEWPORT;
  requestId: number;
  viewport: ChartViewport | null;
}

interface PatternRecoInViewMessage {
  type: string;
  kind: typeof PATTERN_RECO_IN_VIEW;
  requestId: number;
}

interface PatternRecoInViewReplyMessage {
  type: string;
  kind: typeof PATTERN_RECO_IN_VIEW_REPLY;
  requestId: number;
  inView: boolean;
}

interface PatternTurnApplyMessage {
  type: string;
  kind: typeof PATTERN_TURN_APPLY;
  requestId: number;
  turnId: number;
  payload: PatternPayload;
  chartViewport?: ChartViewport | null;
  richExport?: boolean;
}

interface PatternTurnApplyResultMessage {
  type: string;
  kind: typeof PATTERN_TURN_APPLY_RESULT;
  requestId: number;
  turnId: number;
  ok: boolean;
  reason?: string;
  overlayResult: PatternOverlaysAppliedResult;
  viewport?: ChartViewport | null;
  annotatedLabel?: string;
  annotatedBuffer?: ArrayBuffer;
  richSvgBuffer?: ArrayBuffer;
  richSvgMarkup?: string;
  richWidth?: number;
  richHeight?: number;
  richDataUrl?: string;
  richLabel?: string;
}

interface StoreVisionBaseMessage {
  type: string;
  kind: typeof STORE_VISION_BASE;
  requestId: number;
  turnId: number;
  buffer: ArrayBuffer;
  chartViewport?: ChartViewport | null;
}

interface StoreVisionBaseResultMessage {
  type: string;
  kind: typeof STORE_VISION_BASE_RESULT;
  requestId: number;
  ok: boolean;
  reason?: string;
}

interface ClearVisionBasesMessage {
  type: string;
  kind: typeof CLEAR_VISION_BASES;
}

function isSyncPayload(msg: unknown): msg is { type: string; kind: string } {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    'type' in msg &&
    (msg as { type: string }).type === MESSAGE_TYPE &&
    'kind' in msg
  );
}

function isPatternPayload(value: unknown): value is PatternPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    'patterns' in value &&
    Array.isArray((value as PatternPayload).patterns)
  );
}

function isTradingPlanPayload(value: unknown): value is TradingPlanPayload {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as TradingPlanPayload).direction === 'string' &&
    typeof (value as TradingPlanPayload).entry === 'string' &&
    Array.isArray((value as TradingPlanPayload).targets) &&
    typeof (value as TradingPlanPayload).invalidation === 'string' &&
    typeof (value as TradingPlanPayload).timing === 'string'
  );
}

function isChartViewport(value: unknown): value is ChartViewport {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as ChartViewport).bar_offset === 'number' &&
    typeof (value as ChartViewport).bar_count === 'number'
  );
}

/** Forwards pattern and trading-plan overlays from the chat popup to the main chart window. */
@Injectable({
  providedIn: 'root',
})
export class PatternRecoCrossWindowService {
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly ngZone = inject(NgZone);
  private readonly ohlcLoad = inject(CenterOhlcLoadService);
  private readonly chartTimeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly layoutService = inject(CenterSectionsLayoutService);
  private readonly screenshotService = inject(ScreenshotService);
  private readonly patternOverlayPaintDriver = inject(
    PatternOverlayPaintDriver,
  );
  private readonly patternTurnPipeline = inject(PatternTurnPipelineService);
  private readonly patternRichExport = inject(PatternRichExportService);

  private mainTurnQueue: Promise<void> = Promise.resolve();
  private latestMainTurnId = 0;

  private readonly isPopup = typeof window !== 'undefined' && !!window.opener;
  private nextRequestId = 0;
  private pendingPlanApply: {
    requestId: number;
    resolve: (result: PatternOverlaysAppliedResult) => void;
  } | null = null;
  private pendingPlanApplyTimeout: ReturnType<typeof setTimeout> | null = null;
  private pendingViewport: {
    requestId: number;
    resolve: (viewport: ChartViewport | null) => void;
  } | null = null;
  private pendingViewportTimeout: ReturnType<typeof setTimeout> | null = null;
  private pendingInView: {
    requestId: number;
    resolve: (inView: boolean) => void;
  } | null = null;
  private pendingInViewTimeout: ReturnType<typeof setTimeout> | null = null;
  private pendingPatternTurn: {
    requestId: number;
    turnId: number;
    resolve: (
      result: PatternTurnApplyResult & {
        requestId: number;
        turnId: number;
      },
    ) => void;
  } | null = null;
  private pendingPatternTurnTimeout: ReturnType<typeof setTimeout> | null =
    null;
  private pendingStoreVision: {
    requestId: number;
    resolve: (ok: boolean) => void;
  } | null = null;
  private pendingStoreVisionTimeout: ReturnType<typeof setTimeout> | null =
    null;
  private messageHandler = (event: MessageEvent): void =>
    this.handleMessage(event);

  /** Constructs the instance. */
  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('message', this.messageHandler);
  }

  /** True when this window is the chat popup opened from the main chart window. */
  isChatPopup(): boolean {
    return this.isPopup;
  }

  /** True when Plan + Pattern reco section is in layout and mounted in the main chart DOM. */
  isPlanPatternRecoSectionInViewLocally(): boolean {
    return isPlanPatternRecoSectionInViewLocally(
      this.layoutService,
      this.screenshotService,
    );
  }

  /** Popup path: asks main window whether Plan + Pattern reco is in view. */
  requestPlanPatternRecoSectionInViewFromMain(
    timeoutMs = IN_VIEW_REQUEST_TIMEOUT_MS,
  ): Promise<boolean> {
    if (!this.isPopup) {
      return Promise.resolve(this.isPlanPatternRecoSectionInViewLocally());
    }
    const requestId = ++this.nextRequestId;
    return new Promise((resolve) => {
      this.clearPendingInView();
      this.pendingInView = { requestId, resolve };
      try {
        if (window.opener?.closed) {
          this.clearPendingInView();
          resolve(false);
          return;
        }
        const message: PatternRecoInViewMessage = {
          type: MESSAGE_TYPE,
          kind: PATTERN_RECO_IN_VIEW,
          requestId,
        };
        window.opener?.postMessage(message, postMessageTargetOrigin());
      } catch {
        this.clearPendingInView();
        resolve(false);
        return;
      }
      this.pendingInViewTimeout = setTimeout(() => {
        if (this.pendingInView?.requestId !== requestId) {
          return;
        }
        this.clearPendingInView();
        resolve(false);
      }, timeoutMs);
    });
  }

  /** Whether is plan pattern reco section in view. */
  async isPlanPatternRecoSectionInView(): Promise<boolean> {
    if (this.isPopup) {
      return this.requestPlanPatternRecoSectionInViewFromMain();
    }
    return this.isPlanPatternRecoSectionInViewLocally();
  }

  /** Resolves visible chart viewport from the main chart window (popup path). */
  requestChartViewportFromMain(
    timeoutMs = VIEWPORT_REQUEST_TIMEOUT_MS,
  ): Promise<ChartViewport | null> {
    if (!this.isPopup) {
      return Promise.resolve(this.resolveChartViewportLocally());
    }
    const requestId = ++this.nextRequestId;
    return new Promise((resolve) => {
      this.clearPendingViewport();
      this.pendingViewport = { requestId, resolve };
      try {
        if (window.opener?.closed) {
          this.clearPendingViewport();
          resolve(null);
          return;
        }
        const message: GetChartViewportMessage = {
          type: MESSAGE_TYPE,
          kind: GET_CHART_VIEWPORT,
          requestId,
        };
        window.opener?.postMessage(message, postMessageTargetOrigin());
      } catch {
        this.clearPendingViewport();
        resolve(null);
        return;
      }
      this.pendingViewportTimeout = setTimeout(() => {
        if (this.pendingViewport?.requestId !== requestId) {
          return;
        }
        this.clearPendingViewport();
        resolve(null);
      }, timeoutMs);
    });
  }

  /** Resolves viewport from pattern-reco pane OHLC and visible logical range. */
  resolveChartViewportLocally(): ChartViewport | null {
    const candles = this.ohlcLoad.data().candles;
    return resolvePatternRecoChartViewport(
      this.layoutService.patternRecoSectionId(),
      candles,
      this.chartTimeScaleSync,
    );
  }

  /** Popup path: runs overlay paint and annotated capture on main. */
  runPatternTurnApply(params: {
    turnId: number;
    payload: PatternPayload;
    chartViewport?: ChartViewport | null;
    richExport?: boolean;
    timeoutMs?: number;
  }): Promise<PatternTurnApplyResult & { requestId: number; turnId: number }> {
    const { turnId, payload, chartViewport, richExport } = params;
    const timeoutMs = params.timeoutMs ?? DEFAULT_PATTERN_TURN_TIMEOUT_MS;
    if (!this.isPopup) {
      return Promise.resolve({
        requestId: 0,
        turnId,
        ok: false,
        reason: 'not_chat_popup',
        overlayResult: {
          ok: false,
          priceLineCount: 0,
          trendlineCount: 0,
          reason: 'not_chat_popup',
        },
        viewport: null,
      });
    }
    const requestId = ++this.nextRequestId;
    return new Promise((resolve) => {
      if (this.pendingPatternTurn) {
        const superseded = this.pendingPatternTurn;
        this.clearPendingPatternTurn();
        superseded.resolve({
          requestId: superseded.requestId,
          turnId: superseded.turnId,
          ok: false,
          reason: 'superseded',
          overlayResult: {
            ok: false,
            priceLineCount: 0,
            trendlineCount: 0,
            reason: 'superseded',
          },
          viewport: null,
        });
      }
      this.pendingPatternTurn = { requestId, turnId, resolve };
      try {
        if (window.opener?.closed) {
          this.clearPendingPatternTurn();
          resolve({
            requestId,
            turnId,
            ok: false,
            reason: 'main_window_closed',
            overlayResult: {
              ok: false,
              priceLineCount: 0,
              trendlineCount: 0,
              reason: 'main_window_closed',
            },
            viewport: null,
          });
          return;
        }
        const message: PatternTurnApplyMessage = {
          type: MESSAGE_TYPE,
          kind: PATTERN_TURN_APPLY,
          requestId,
          turnId,
          payload,
          chartViewport: chartViewport ?? null,
          richExport: richExport === true,
        };
        window.opener?.postMessage(message, postMessageTargetOrigin());
      } catch {
        this.clearPendingPatternTurn();
        resolve({
          requestId,
          turnId,
          ok: false,
          reason: 'post_message_failed',
          overlayResult: {
            ok: false,
            priceLineCount: 0,
            trendlineCount: 0,
            reason: 'post_message_failed',
          },
          viewport: null,
        });
        return;
      }
      this.pendingPatternTurnTimeout = setTimeout(() => {
        if (this.pendingPatternTurn?.requestId !== requestId) {
          return;
        }
        this.clearPendingPatternTurn();
        resolve({
          requestId,
          turnId,
          ok: false,
          reason: 'timeout',
          overlayResult: {
            ok: false,
            priceLineCount: 0,
            trendlineCount: 0,
            reason: 'timeout',
          },
          viewport: null,
        });
      }, timeoutMs);
    });
  }

  /** Popup path: clears frozen vision captures on the main chart window. */
  clearVisionBasesOnMain(): void {
    if (!this.isPopup) {
      this.patternRichExport.clearAllVisionBases();
      return;
    }
    try {
      if (window.opener?.closed) {
        return;
      }
      const message: ClearVisionBasesMessage = {
        type: MESSAGE_TYPE,
        kind: CLEAR_VISION_BASES,
      };
      window.opener?.postMessage(message, postMessageTargetOrigin());
    } catch {
      // opener closed or origin mismatch
    }
  }

  /** Popup path: stores turn screenshot on the main chart window. */
  storeVisionBaseOnMain(
    turnId: number,
    blob: Blob,
    chartViewport?: ChartViewport | null,
    timeoutMs = STORE_VISION_BASE_TIMEOUT_MS,
  ): Promise<boolean> {
    if (!this.isPopup) {
      return this.patternRichExport
        .storeVisionBaseFromCapture(turnId, blob, chartViewport)
        .then(() => true);
    }
    const requestId = ++this.nextRequestId;
    return new Promise((resolve) => {
      this.clearPendingStoreVision();
      this.pendingStoreVision = { requestId, resolve };
      void blob
        .arrayBuffer()
        .then((buffer) => {
          try {
            if (window.opener?.closed) {
              this.clearPendingStoreVision();
              resolve(false);
              return;
            }
            const message: StoreVisionBaseMessage = {
              type: MESSAGE_TYPE,
              kind: STORE_VISION_BASE,
              requestId,
              turnId,
              buffer,
              chartViewport: chartViewport ?? null,
            };
            window.opener?.postMessage(message, postMessageTargetOrigin(), [
              buffer,
            ]);
            this.pendingStoreVisionTimeout = setTimeout(() => {
              if (this.pendingStoreVision?.requestId !== requestId) {
                return;
              }
              this.clearPendingStoreVision();
              resolve(false);
            }, timeoutMs);
          } catch {
            this.clearPendingStoreVision();
            resolve(false);
          }
        })
        .catch(() => {
          this.clearPendingStoreVision();
          resolve(false);
        });
    });
  }

  /** Sends trading plan to the main window and waits until overlays are painted there. */
  applyTradingPlanOnMainAndWait(
    plan: TradingPlanPayload,
    timeoutMs = DEFAULT_APPLY_TIMEOUT_MS,
  ): Promise<PatternOverlaysAppliedResult> {
    if (!this.isPopup) {
      return Promise.resolve({
        ok: false,
        priceLineCount: 0,
        trendlineCount: 0,
        reason: 'not_chat_popup',
      });
    }
    const requestId = ++this.nextRequestId;
    return new Promise((resolve) => {
      this.clearPendingPlanApply();
      this.pendingPlanApply = { requestId, resolve };
      try {
        if (window.opener?.closed) {
          this.clearPendingPlanApply();
          resolve({
            ok: false,
            priceLineCount: 0,
            trendlineCount: 0,
            reason: 'main_window_closed',
          });
          return;
        }
        const message: TradingPlanOverlayMessage = {
          type: MESSAGE_TYPE,
          kind: TRADING_PLAN_OVERLAY,
          requestId,
          plan,
        };
        window.opener?.postMessage(message, postMessageTargetOrigin());
      } catch {
        this.clearPendingPlanApply();
        resolve({
          ok: false,
          priceLineCount: 0,
          trendlineCount: 0,
          reason: 'post_message_failed',
        });
        return;
      }
      this.pendingPlanApplyTimeout = setTimeout(() => {
        if (this.pendingPlanApply?.requestId !== requestId) {
          return;
        }
        this.clearPendingPlanApply();
        resolve({
          ok: false,
          priceLineCount: 0,
          trendlineCount: 0,
          reason: 'timeout',
        });
      }, timeoutMs);
    });
  }

  /** Clears pattern overlays on the main window chart (popup path). */
  clearOnMain(): void {
    if (!this.isPopup || window.opener?.closed) {
      return;
    }
    try {
      const message: PatternClearMessage = {
        type: MESSAGE_TYPE,
        kind: PATTERN_CLEAR,
      };
      window.opener?.postMessage(message, postMessageTargetOrigin());
    } catch {
      // opener closed or origin mismatch
    }
  }

  private handleMessage(event: MessageEvent): void {
    if (event.source === window || !isSyncPayload(event.data)) {
      return;
    }
    if (!acceptsPostMessageOrigin(event.origin)) {
      return;
    }
    const kind = (event.data as { kind: string }).kind;
    if (this.isPopup && kind === PATTERN_TURN_APPLY_RESULT) {
      this.handlePatternTurnResultOnPopup(
        event.data as PatternTurnApplyResultMessage,
      );
      return;
    }
    if (this.isPopup && kind === PATTERN_OVERLAYS_APPLIED) {
      this.handleOverlaysAppliedOnPopup(
        event.data as PatternOverlaysAppliedMessage,
      );
      return;
    }
    if (this.isPopup && kind === CHART_VIEWPORT) {
      this.handleChartViewportOnPopup(event.data as ChartViewportReplyMessage);
      return;
    }
    if (this.isPopup && kind === PATTERN_RECO_IN_VIEW_REPLY) {
      this.handleInViewReplyOnPopup(
        event.data as PatternRecoInViewReplyMessage,
      );
      return;
    }
    if (this.isPopup && kind === STORE_VISION_BASE_RESULT) {
      this.handleStoreVisionBaseResultOnPopup(
        event.data as StoreVisionBaseResultMessage,
      );
      return;
    }
    if (!this.isPopup && kind === GET_CHART_VIEWPORT && event.source) {
      const data = event.data as GetChartViewportMessage;
      if (typeof data.requestId !== 'number') {
        return;
      }
      this.sendChartViewport(event.source as Window, data.requestId);
      return;
    }
    if (!this.isPopup && kind === PATTERN_RECO_IN_VIEW && event.source) {
      const data = event.data as PatternRecoInViewMessage;
      if (typeof data.requestId !== 'number') {
        return;
      }
      this.sendPatternRecoInView(event.source as Window, data.requestId);
      return;
    }
    if (!this.isPopup && kind === PATTERN_TURN_APPLY && event.source) {
      const data = event.data as PatternTurnApplyMessage;
      if (
        typeof data.requestId !== 'number' ||
        typeof data.turnId !== 'number' ||
        !isPatternPayload(data.payload)
      ) {
        return;
      }
      void this.enqueueMainTurn(() =>
        this.handlePatternTurnApplyOnMain(
          event.source as Window,
          data.requestId,
          data.turnId,
          data.payload,
          data.chartViewport ?? null,
          data.richExport === true,
        ),
      );
      return;
    }
    if (!this.isPopup && kind === STORE_VISION_BASE && event.source) {
      const data = event.data as StoreVisionBaseMessage;
      if (
        typeof data.requestId !== 'number' ||
        typeof data.turnId !== 'number' ||
        !(data.buffer instanceof ArrayBuffer)
      ) {
        return;
      }
      void this.handleStoreVisionBaseOnMain(
        event.source as Window,
        data.requestId,
        data.turnId,
        data.buffer,
        data.chartViewport ?? null,
      );
      return;
    }
    if (!this.isPopup && kind === CLEAR_VISION_BASES) {
      this.ngZone.run(() => this.patternRichExport.clearAllVisionBases());
      return;
    }
    if (!this.isPopup && kind === TRADING_PLAN_OVERLAY && event.source) {
      const data = event.data as TradingPlanOverlayMessage;
      if (
        typeof data.requestId !== 'number' ||
        !isTradingPlanPayload(data.plan)
      ) {
        return;
      }
      void this.handleTradingPlanOverlayOnMain(
        event.source as Window,
        data.requestId,
        data.plan,
      );
      return;
    }
    if (!this.isPopup && kind === PATTERN_CLEAR) {
      this.ngZone.run(() => this.patternRecognition.clear());
    }
  }

  private handleInViewReplyOnPopup(data: PatternRecoInViewReplyMessage): void {
    const pending = this.pendingInView;
    if (!pending || pending.requestId !== data.requestId) {
      return;
    }
    this.clearPendingInView();
    this.ngZone.run(() => pending.resolve(data.inView === true));
  }

  private sendPatternRecoInView(target: Window, requestId: number): void {
    const inView = this.isPlanPatternRecoSectionInViewLocally();
    try {
      const message: PatternRecoInViewReplyMessage = {
        type: MESSAGE_TYPE,
        kind: PATTERN_RECO_IN_VIEW_REPLY,
        requestId,
        inView,
      };
      target.postMessage(message, postMessageTargetOrigin());
    } catch {
      // target closed or origin mismatch
    }
  }

  private handleChartViewportOnPopup(data: ChartViewportReplyMessage): void {
    const pending = this.pendingViewport;
    if (!pending || pending.requestId !== data.requestId) {
      return;
    }
    this.clearPendingViewport();
    const viewport =
      data.viewport != null && isChartViewport(data.viewport)
        ? data.viewport
        : null;
    this.ngZone.run(() => pending.resolve(viewport));
  }

  private sendChartViewport(target: Window, requestId: number): void {
    const viewport = this.resolveChartViewportLocally();
    try {
      const message: ChartViewportReplyMessage = {
        type: MESSAGE_TYPE,
        kind: CHART_VIEWPORT,
        requestId,
        viewport,
      };
      target.postMessage(message, postMessageTargetOrigin());
    } catch {
      // target closed or origin mismatch
    }
  }

  private handlePatternTurnResultOnPopup(
    data: PatternTurnApplyResultMessage,
  ): void {
    const pending = this.pendingPatternTurn;
    if (!pending || pending.requestId !== data.requestId) {
      return;
    }
    if (pending.turnId !== data.turnId) {
      return;
    }
    this.clearPendingPatternTurn();
    const overlayResult: PatternOverlaysAppliedResult = {
      ok: data.overlayResult?.ok === true,
      priceLineCount:
        typeof data.overlayResult?.priceLineCount === 'number'
          ? data.overlayResult.priceLineCount
          : 0,
      trendlineCount:
        typeof data.overlayResult?.trendlineCount === 'number'
          ? data.overlayResult.trendlineCount
          : 0,
      reason:
        typeof data.overlayResult?.reason === 'string'
          ? data.overlayResult.reason
          : undefined,
    };
    const viewport =
      data.viewport != null && isChartViewport(data.viewport)
        ? data.viewport
        : null;
    this.ngZone.run(() => {
      pending.resolve({
        requestId: data.requestId,
        turnId: data.turnId,
        ok: data.ok === true,
        reason: typeof data.reason === 'string' ? data.reason : undefined,
        overlayResult,
        viewport,
        annotatedLabel:
          typeof data.annotatedLabel === 'string'
            ? data.annotatedLabel
            : undefined,
        annotatedBuffer:
          data.annotatedBuffer instanceof ArrayBuffer
            ? data.annotatedBuffer
            : undefined,
        richSvgBuffer:
          data.richSvgBuffer instanceof ArrayBuffer
            ? data.richSvgBuffer
            : undefined,
        richSvgMarkup:
          typeof data.richSvgMarkup === 'string'
            ? data.richSvgMarkup
            : undefined,
        richWidth:
          typeof data.richWidth === 'number' ? data.richWidth : undefined,
        richHeight:
          typeof data.richHeight === 'number' ? data.richHeight : undefined,
        richDataUrl:
          typeof data.richDataUrl === 'string' ? data.richDataUrl : undefined,
        richLabel:
          typeof data.richLabel === 'string' ? data.richLabel : undefined,
      });
    });
  }

  private handleStoreVisionBaseResultOnPopup(
    data: StoreVisionBaseResultMessage,
  ): void {
    const pending = this.pendingStoreVision;
    if (!pending || pending.requestId !== data.requestId) {
      return;
    }
    this.clearPendingStoreVision();
    this.ngZone.run(() => pending.resolve(data.ok === true));
  }

  private async handleStoreVisionBaseOnMain(
    target: Window,
    requestId: number,
    turnId: number,
    buffer: ArrayBuffer,
    chartViewport: ChartViewport | null,
  ): Promise<void> {
    let ok;
    let reason: string | undefined;
    try {
      await this.patternRichExport.storeVisionBaseFromCapture(
        turnId,
        new Blob([buffer], { type: 'image/png' }),
        chartViewport,
      );
      ok = this.patternRichExport.getVisionBaseForTurn(turnId) != null;
      if (!ok) {
        reason = 'vision_store_failed';
      }
    } catch {
      ok = false;
      reason = 'vision_store_failed';
    }
    try {
      const message: StoreVisionBaseResultMessage = {
        type: MESSAGE_TYPE,
        kind: STORE_VISION_BASE_RESULT,
        requestId,
        ok,
        reason,
      };
      target.postMessage(message, postMessageTargetOrigin());
    } catch {
      // target closed or origin mismatch
    }
  }

  private handleOverlaysAppliedOnPopup(
    data: PatternOverlaysAppliedMessage,
  ): void {
    const planPending = this.pendingPlanApply;
    if (!planPending || planPending.requestId !== data.requestId) {
      return;
    }
    this.clearPendingPlanApply();
    this.ngZone.run(() => {
      planPending.resolve(this.overlaysAppliedResultFromMessage(data));
    });
  }

  private overlaysAppliedResultFromMessage(
    data: PatternOverlaysAppliedMessage,
  ): PatternOverlaysAppliedResult {
    return {
      ok: data.ok === true,
      priceLineCount:
        typeof data.priceLineCount === 'number' ? data.priceLineCount : 0,
      trendlineCount:
        typeof data.trendlineCount === 'number' ? data.trendlineCount : 0,
      reason: typeof data.reason === 'string' ? data.reason : undefined,
    };
  }

  private enqueueMainTurn(work: () => Promise<void>): Promise<void> {
    const run = this.mainTurnQueue.then(work);
    this.mainTurnQueue = run.catch(() => undefined);
    return run;
  }

  private async handlePatternTurnApplyOnMain(
    target: Window,
    requestId: number,
    turnId: number,
    payload: PatternPayload,
    chartViewport: ChartViewport | null,
    richExport: boolean,
  ): Promise<void> {
    if (turnId < this.latestMainTurnId) {
      this.sendPatternTurnResult(target, requestId, turnId, {
        ok: false,
        reason: 'stale_turn',
        overlayResult: {
          ok: false,
          priceLineCount: 0,
          trendlineCount: 0,
          reason: 'stale_turn',
        },
        viewport: chartViewport,
      });
      return;
    }
    this.latestMainTurnId = turnId;

    const inView = this.isPlanPatternRecoSectionInViewLocally();
    try {
      const pipelineResult = await this.patternTurnPipeline.runTurnSteps(
        {
          turnId,
          requestId,
          payload,
          chartViewport,
          inView,
        },
        () => this.resolveChartViewportLocally(),
      );
      logPatternTurn(turnId, 'rpc_reply', {
        requestId,
        overlayOk: pipelineResult.overlayResult.ok,
        hasAnnotated: pipelineResult.annotatedBuffer != null,
        ok: pipelineResult.ok,
        reason: pipelineResult.reason ?? null,
      });
      let richSvgBuffer: ArrayBuffer | undefined;
      let richSvgMarkup: string | undefined;
      let richWidth: number | undefined;
      let richHeight: number | undefined;
      let richLabel: string | undefined;
      if (
        richExport &&
        pipelineResult.ok &&
        pipelineResult.annotatedBuffer != null
      ) {
        const pattern = payload.patterns?.[0];
        if (pattern) {
          const rich = await this.patternRichExport.buildRichCardFromVisionBase(
            turnId,
            pattern,
          );
          logPatternTurn(turnId, 'step3_svg', {
            ok: rich.ok,
            reason: rich.ok ? null : rich.reason,
            base_source: 'vision_base',
          });
          if (rich.ok) {
            richSvgMarkup = rich.svgMarkup;
            richSvgBuffer = new TextEncoder().encode(rich.svgMarkup).buffer;
            richWidth = rich.payload.width;
            richHeight = rich.payload.height;
            richLabel = rich.label;
          }
        }
      }
      this.sendPatternTurnResult(target, requestId, turnId, {
        ok: pipelineResult.ok,
        reason: pipelineResult.reason,
        overlayResult: pipelineResult.overlayResult,
        viewport: pipelineResult.viewport,
        annotatedLabel: pipelineResult.annotatedLabel,
        annotatedBuffer: pipelineResult.annotatedBuffer ?? undefined,
        richSvgBuffer,
        richSvgMarkup,
        richWidth,
        richHeight,
        richLabel,
      });
    } catch {
      this.sendPatternTurnResult(target, requestId, turnId, {
        ok: false,
        reason: 'handler_error',
        overlayResult: {
          ok: false,
          priceLineCount: 0,
          trendlineCount: 0,
          reason: 'handler_error',
        },
        viewport: chartViewport,
      });
    }
  }

  private sendPatternTurnResult(
    target: Window,
    requestId: number,
    turnId: number,
    result: PatternTurnApplyResult,
  ): void {
    try {
      const transfer: ArrayBuffer[] = [];
      if (result.annotatedBuffer) {
        transfer.push(result.annotatedBuffer);
      }
      if (result.richSvgBuffer) {
        transfer.push(result.richSvgBuffer);
      }
      const message: PatternTurnApplyResultMessage = {
        type: MESSAGE_TYPE,
        kind: PATTERN_TURN_APPLY_RESULT,
        requestId,
        turnId,
        ok: result.ok,
        reason: result.reason,
        overlayResult: result.overlayResult,
        viewport: result.viewport,
        annotatedLabel: result.annotatedLabel,
        annotatedBuffer: result.annotatedBuffer,
        richSvgBuffer: result.richSvgBuffer,
        richWidth: result.richWidth,
        richHeight: result.richHeight,
        richLabel: result.richLabel,
      };
      target.postMessage(message, postMessageTargetOrigin(), transfer);
    } catch {
      // target closed or origin mismatch
    }
  }

  private async handleTradingPlanOverlayOnMain(
    target: Window,
    requestId: number,
    plan: TradingPlanPayload,
  ): Promise<void> {
    if (!this.isPlanPatternRecoSectionInViewLocally()) {
      this.sendOverlaysApplied(target, requestId, {
        ok: false,
        priceLineCount: 0,
        trendlineCount: 0,
        reason: 'not_in_view',
      });
      return;
    }
    let result: PatternOverlaysAppliedResult = {
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'handler_error',
    };
    try {
      this.ngZone.run(() => {
        this.patternRecognition.setTradingPlan(plan);
      });
      result = await this.resolvePaintResult(
        this.patternRecognition.countDrawableElementsForPlan(plan),
      );
    } catch {
      result = {
        ok: false,
        priceLineCount: 0,
        trendlineCount: 0,
        reason: 'handler_error',
      };
    } finally {
      this.sendOverlaysApplied(target, requestId, result);
    }
  }

  private async resolvePaintResult(drawable: {
    overlays: number;
    trendlines: number;
  }): Promise<PatternOverlaysAppliedResult> {
    const mapped = await this.patternOverlayPaintDriver.paintAndWaitUntilReady(
      drawable,
      PATTERN_PAINT_ACK_TIMEOUT_MS,
    );
    return {
      ok: mapped.ok,
      priceLineCount: mapped.priceLineCount,
      trendlineCount: mapped.trendlineCount,
      reason: mapped.ok ? undefined : (mapped.reason ?? 'overlay_failed'),
    };
  }

  private sendOverlaysApplied(
    target: Window,
    requestId: number,
    result: PatternOverlaysAppliedResult,
  ): void {
    try {
      const message: PatternOverlaysAppliedMessage = {
        type: MESSAGE_TYPE,
        kind: PATTERN_OVERLAYS_APPLIED,
        requestId,
        ok: result.ok,
        priceLineCount: result.priceLineCount,
        trendlineCount: result.trendlineCount,
        reason: result.reason,
      };
      target.postMessage(message, postMessageTargetOrigin());
    } catch {
      // target closed or origin mismatch
    }
  }

  private clearPendingPlanApply(): void {
    if (this.pendingPlanApplyTimeout != null) {
      clearTimeout(this.pendingPlanApplyTimeout);
      this.pendingPlanApplyTimeout = null;
    }
    this.pendingPlanApply = null;
  }

  private clearPendingViewport(): void {
    if (this.pendingViewportTimeout != null) {
      clearTimeout(this.pendingViewportTimeout);
      this.pendingViewportTimeout = null;
    }
    this.pendingViewport = null;
  }

  private clearPendingInView(): void {
    if (this.pendingInViewTimeout != null) {
      clearTimeout(this.pendingInViewTimeout);
      this.pendingInViewTimeout = null;
    }
    this.pendingInView = null;
  }

  private clearPendingPatternTurn(): void {
    if (this.pendingPatternTurnTimeout != null) {
      clearTimeout(this.pendingPatternTurnTimeout);
      this.pendingPatternTurnTimeout = null;
    }
    this.pendingPatternTurn = null;
  }

  private clearPendingStoreVision(): void {
    if (this.pendingStoreVisionTimeout != null) {
      clearTimeout(this.pendingStoreVisionTimeout);
      this.pendingStoreVisionTimeout = null;
    }
    this.pendingStoreVision = null;
  }
}
