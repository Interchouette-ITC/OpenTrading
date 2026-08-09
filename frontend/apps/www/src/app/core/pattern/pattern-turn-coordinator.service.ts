// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { inject, Injectable, NgZone } from '@angular/core';
import type { PatternScreenshotPayload } from '../ai/conversation.service';
import type { PatternPayload } from '../ai/llm-chat.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import {
  PatternRecoCrossWindowService,
  type PatternTurnApplyResult,
} from './pattern-reco-cross-window.service';
import { PatternTurnPipelineService } from './pattern-turn-pipeline.service';
import { PatternRichExportService } from './pattern-rich-export.service';
import { PATTERN_TURN_RPC_TIMEOUT_MS } from './pattern-chart-ready.util';
import { buildPatternScreenshotLabel } from './pattern-screenshot-label.util';
import {
  patternScreenshotFromPngBuffer,
  patternScreenshotFromSvgMarkup,
} from './pattern-screenshot-display.util';
import { decodeHybridSvgDataUrl } from './pattern-hybrid-svg.util';
import { resolveBlobDimensions } from './pattern-capture-snapshot.util';
import { logPatternTurn } from './pattern-turn-debug.util';
import { logPatternRichExport } from './pattern-rich-export-debug.util';

export interface PatternTurnBeginOptions {
  richExport: boolean;
  patternRecoActive?: boolean;
  onProgress?: (progress: PatternTurnProgress) => void;
}

export interface PatternTurnProgress {
  patternScreenshot?: PatternScreenshotPayload;
  patternScreenshotRich?: PatternScreenshotPayload;
}

export interface PatternTurnResult {
  turnId: number;
  patternScreenshot?: PatternScreenshotPayload;
  patternScreenshotRich?: PatternScreenshotPayload;
  streamedPattern?: PatternPayload;
}

interface TurnState {
  turnId: number;
  richExport: boolean;
  patternRecoActive: boolean;
  onProgress?: (progress: PatternTurnProgress) => void;
  result: PatternTurnResult;
  inFlight: Promise<void> | null;
  frameGeneration: number;
}

/** Serializes pattern-reco overlay paint and screenshot capture per chat turn. */
@Injectable({
  providedIn: 'root',
})
export class PatternTurnCoordinatorService {
  private readonly ngZone = inject(NgZone);
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly patternRecoCrossWindow = inject(
    PatternRecoCrossWindowService,
  );
  private readonly patternTurnPipeline = inject(PatternTurnPipelineService);
  private readonly patternRichExport = inject(PatternRichExportService);

  private nextTurnId = 0;
  private readonly turns = new Map<number, TurnState>();

  /** Begin turn. */
  beginTurn(options: PatternTurnBeginOptions): number {
    const turnId = ++this.nextTurnId;
    this.turns.set(turnId, {
      turnId,
      richExport: options.richExport,
      patternRecoActive: options.patternRecoActive ?? true,
      onProgress: options.onProgress,
      result: { turnId },
      inFlight: null,
      frameGeneration: 0,
    });
    logPatternTurn(turnId, 'begin', { richExport: options.richExport });
    return turnId;
  }

  /** Submit pattern frame. */
  submitPatternFrame(turnId: number, payload: PatternPayload): void {
    const state = this.turns.get(turnId);
    if (!state || !state.patternRecoActive) {
      return;
    }
    if ((payload.patterns?.length ?? 0) === 0) {
      return;
    }
    state.frameGeneration += 1;
    const generation = state.frameGeneration;
    state.result.streamedPattern = payload;
    logPatternTurn(turnId, 'frame_received', {
      generation,
      patternCount: payload.patterns?.length ?? 0,
    });
    const prior = state.inFlight;
    const run = (async (): Promise<void> => {
      if (prior) {
        try {
          await prior;
        } catch {
          // prior frame errors are already logged
        }
      }
      if (!this.turns.has(turnId) || state.frameGeneration !== generation) {
        return;
      }
      await this.executePatternFrame(turnId, generation, payload, state);
    })();
    state.inFlight = run;
    void run.catch((error: unknown) => {
      logPatternTurn(turnId, 'frame_error', {
        generation,
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }

  /** Finish turn. */
  async finishTurn(turnId: number): Promise<PatternTurnResult> {
    const state = this.turns.get(turnId);
    if (!state) {
      return { turnId };
    }
    if (state.inFlight) {
      try {
        await state.inFlight;
      } catch {
        // errors logged during frame execution
      }
    }
    logPatternTurn(turnId, 'finish', {
      hasScreenshot: state.result.patternScreenshot != null,
      hasRich: state.result.patternScreenshotRich != null,
    });
    const result = { ...state.result };
    this.turns.delete(turnId);
    this.patternRecognition.setGeometryResolveContext(null);
    this.patternRichExport.clearVisionBaseForTurn(turnId);
    return result;
  }

  /** Cancel turn. */
  async cancelTurn(turnId: number): Promise<PatternTurnResult | null> {
    const state = this.turns.get(turnId);
    if (!state) {
      return null;
    }
    if (state.inFlight) {
      try {
        await state.inFlight;
      } catch {
        // partial screenshots may still be attached
      }
    }
    logPatternTurn(turnId, 'cancel', {});
    const result = { ...state.result };
    this.turns.delete(turnId);
    this.patternRecognition.setGeometryResolveContext(null);
    this.patternRichExport.clearVisionBaseForTurn(turnId);
    return result;
  }

  private async executePatternFrame(
    turnId: number,
    generation: number,
    payload: PatternPayload,
    state: TurnState,
  ): Promise<void> {
    const isStale = (): boolean =>
      state.frameGeneration !== generation || !this.turns.has(turnId);

    this.resolveViewportOnPayload(payload);

    if (this.patternRecoCrossWindow.isChatPopup()) {
      await this.executePopupTurn(turnId, generation, payload, state, isStale);
      return;
    }
    await this.executeMainTurn(turnId, generation, payload, state, isStale);
  }

  private resolveViewportOnPayload(payload: PatternPayload): void {
    if (
      payload.chart_viewport?.bar_offset != null &&
      payload.chart_viewport?.bar_count != null
    ) {
      this.ngZone.run(() => {
        this.patternRecognition.setChartViewport(
          payload.chart_viewport ?? null,
        );
      });
      return;
    }
    const localViewport =
      this.patternRecoCrossWindow.resolveChartViewportLocally();
    if (localViewport) {
      this.ngZone.run(() => {
        this.patternRecognition.ensureChartViewportFallback(localViewport);
      });
    }
  }

  private async executePopupTurn(
    turnId: number,
    generation: number,
    payload: PatternPayload,
    state: TurnState,
    isStale: () => boolean,
  ): Promise<void> {
    const inView =
      await this.patternRecoCrossWindow.isPlanPatternRecoSectionInView();
    if (!inView) {
      logPatternTurn(turnId, 'preflight', {
        ok: false,
        reason: 'not_in_view',
        generation,
      });
      return;
    }

    const rpc = await this.patternRecoCrossWindow.runPatternTurnApply({
      turnId,
      payload,
      chartViewport: this.patternRecognition.getChartViewport(),
      richExport: state.richExport,
      timeoutMs: PATTERN_TURN_RPC_TIMEOUT_MS,
    });
    if (isStale()) {
      logPatternTurn(turnId, 'stale_popup_result', { generation });
      return;
    }
    logPatternTurn(turnId, 'popup_rpc', {
      ok: rpc.ok,
      reason: rpc.reason ?? null,
      overlayOk: rpc.overlayResult.ok,
      requestId: rpc.requestId,
      hasRich: rpc.richSvgBuffer != null || rpc.richDataUrl != null,
    });
    await this.applyRpcArtifacts(turnId, payload, state, rpc, isStale);
  }

  private async executeMainTurn(
    turnId: number,
    generation: number,
    payload: PatternPayload,
    state: TurnState,
    isStale: () => boolean,
  ): Promise<void> {
    const inView =
      this.patternRecoCrossWindow.isPlanPatternRecoSectionInViewLocally();
    if (!inView) {
      logPatternTurn(turnId, 'preflight', {
        ok: false,
        reason: 'not_in_view',
        generation,
      });
      return;
    }

    const pipelineResult = await this.patternTurnPipeline.runTurnSteps(
      {
        turnId,
        payload,
        chartViewport: this.patternRecognition.getChartViewport(),
        inView,
      },
      () => this.patternRecoCrossWindow.resolveChartViewportLocally(),
    );
    if (isStale()) {
      return;
    }

    if (!pipelineResult.ok || !pipelineResult.annotatedBuffer) {
      logPatternTurn(turnId, 'capture_skipped', {
        reason:
          pipelineResult.reason ??
          pipelineResult.overlayResult.reason ??
          'no_post_paint_capture',
      });
      return;
    }

    const rich = await this.buildRichFromVisionBase(turnId, payload, state);
    if (!rich.richPayload) {
      logPatternTurn(turnId, 'rich_skipped', { reason: rich.reason ?? null });
    }

    await this.applyPipelineArtifacts(
      turnId,
      payload,
      state,
      {
        annotatedBuffer: pipelineResult.annotatedBuffer,
        annotatedLabel: pipelineResult.annotatedLabel,
        richPayload: rich.richPayload,
        richLabel: rich.richLabel,
      },
      isStale,
    );
  }

  private async applyRpcArtifacts(
    turnId: number,
    payload: PatternPayload,
    state: TurnState,
    rpc: PatternTurnApplyResult & { requestId: number; turnId: number },
    isStale: () => boolean,
  ): Promise<void> {
    if (!rpc.ok) {
      logPatternTurn(turnId, 'popup_apply', {
        ok: false,
        reason: rpc.reason ?? rpc.overlayResult.reason ?? null,
        requestId: rpc.requestId,
      });
      return;
    }

    if (!rpc.annotatedBuffer) {
      logPatternTurn(turnId, 'capture_skipped', { reason: 'no_annotated_png' });
      return;
    }

    if (state.richExport && !rpc.richSvgBuffer && !rpc.richDataUrl) {
      logPatternTurn(turnId, 'rich_skipped', {
        reason: 'no_rich_from_main',
        requestId: rpc.requestId,
      });
    }

    await this.applyPipelineArtifacts(
      turnId,
      payload,
      state,
      {
        annotatedBuffer: rpc.annotatedBuffer,
        annotatedLabel: rpc.annotatedLabel,
        richSvgBuffer: rpc.richSvgBuffer,
        richSvgMarkup: rpc.richSvgMarkup,
        richWidth: rpc.richWidth,
        richHeight: rpc.richHeight,
        richDataUrl: rpc.richDataUrl,
        richLabel: rpc.richLabel,
      },
      isStale,
    );
    logPatternTurn(turnId, 'popup_apply', {
      ok: true,
      requestId: rpc.requestId,
      hasRich: rpc.richSvgBuffer != null || rpc.richDataUrl != null,
    });
  }

  private async buildRichFromVisionBase(
    turnId: number,
    payload: PatternPayload,
    state: TurnState,
  ): Promise<{
    richPayload?: PatternScreenshotPayload;
    richLabel?: string;
    reason?: string;
  }> {
    if (!state.richExport) {
      return {};
    }
    const pattern = payload.patterns?.[0];
    if (!pattern) {
      return { reason: 'no_pattern_in_payload' };
    }
    const result = await this.patternRichExport.buildRichCardFromVisionBase(
      turnId,
      pattern,
    );
    logPatternTurn(turnId, 'step3_svg', {
      ok: result.ok,
      reason: result.ok ? null : result.reason,
      base_source: 'vision_base',
    });
    if (!result.ok) {
      return { reason: result.reason };
    }
    return { richPayload: result.payload, richLabel: result.label };
  }

  private async applyPipelineArtifacts(
    turnId: number,
    payload: PatternPayload,
    state: TurnState,
    artifacts: {
      annotatedBuffer: ArrayBuffer;
      annotatedLabel?: string;
      annotatedWidth?: number;
      annotatedHeight?: number;
      richPayload?: PatternScreenshotPayload;
      richSvgBuffer?: ArrayBuffer;
      richSvgMarkup?: string;
      richWidth?: number;
      richHeight?: number;
      richDataUrl?: string;
      richLabel?: string;
    },
    isStale: () => boolean,
  ): Promise<void> {
    const annotatedBlob = new Blob([artifacts.annotatedBuffer], {
      type: 'image/png',
    });
    let width = artifacts.annotatedWidth;
    let height = artifacts.annotatedHeight;
    if ((width == null || height == null) && annotatedBlob.size >= 5120) {
      try {
        const dims = await resolveBlobDimensions(annotatedBlob);
        width = dims.width;
        height = dims.height;
      } catch {
        // aspect-ratio reservation is optional when decode fails
      }
    }
    const screenshot = patternScreenshotFromPngBuffer(
      artifacts.annotatedLabel ??
        buildPatternScreenshotLabel(payload.patterns?.[0]),
      artifacts.annotatedBuffer,
      width,
      height,
    );
    state.result.patternScreenshot = screenshot;
    state.onProgress?.({ patternScreenshot: screenshot });

    let rich: PatternScreenshotPayload | undefined = artifacts.richPayload;
    if (!rich && state.richExport && artifacts.richLabel) {
      if (
        artifacts.richSvgMarkup &&
        artifacts.richWidth &&
        artifacts.richHeight
      ) {
        rich = patternScreenshotFromSvgMarkup(
          artifacts.richLabel,
          artifacts.richSvgMarkup,
          artifacts.richWidth,
          artifacts.richHeight,
        );
      } else if (
        artifacts.richSvgBuffer &&
        artifacts.richWidth &&
        artifacts.richHeight
      ) {
        const markup = new TextDecoder().decode(artifacts.richSvgBuffer);
        rich = patternScreenshotFromSvgMarkup(
          artifacts.richLabel,
          markup,
          artifacts.richWidth,
          artifacts.richHeight,
        );
      } else if (
        artifacts.richDataUrl &&
        artifacts.richDataUrl.startsWith('data:image/svg+xml')
      ) {
        const markup = decodeHybridSvgDataUrl(artifacts.richDataUrl);
        rich = markup
          ? patternScreenshotFromSvgMarkup(
              artifacts.richLabel,
              markup,
              artifacts.richWidth ?? 640,
              artifacts.richHeight ?? 360,
            )
          : {
              label: artifacts.richLabel,
              dataUrl: artifacts.richDataUrl,
              mimeType: 'image/svg+xml',
            };
      }
    }

    if (rich) {
      state.result.patternScreenshotRich = rich;
      state.onProgress?.({
        patternScreenshot: screenshot,
        patternScreenshotRich: rich,
      });
      logPatternRichExport('chat_rich_attached', { label: rich.label, turnId });
    }

    if (isStale()) {
      return;
    }
  }
}
