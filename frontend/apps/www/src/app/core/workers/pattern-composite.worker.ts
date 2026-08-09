// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/// <reference lib="webworker" />

import { buildPatternRichOverlayBodyFromGeometry } from '../pattern/pattern-svg-families.util';
import {
  blobToDataUrl,
  hybridLegendItemCount,
  wrapHybridPatternSvg,
} from '../pattern/pattern-hybrid-svg.util';
import {
  biasFromString,
  hybridLegendBandHeight,
} from '../pattern/pattern-svg-builder.util';
import { drawPatternBadgeFromLayout } from '../pattern/pattern-screenshot-badge.util';
import type {
  BuildHybridSvgWorkerInput,
  CompositeBadgeWorkerInput,
  PatternCompositeWorkerResponse,
  PatternCompositeWorkerResult,
} from './pattern-composite-worker.types';

interface WorkerRequestEnvelope {
  requestId: number;
  type: string;
}

async function handleBuildHybridSvg(
  input: BuildHybridSvgWorkerInput,
): Promise<PatternCompositeWorkerResult> {
  try {
    const baseBlob = new Blob([input.baseBuffer], { type: 'image/png' });
    const basePngDataUrl = await blobToDataUrl(baseBlob);
    const overlayBody = buildPatternRichOverlayBodyFromGeometry(
      input.pattern,
      input.viewport,
      input.width,
      input.height,
      input.candles,
      input.plotRect,
      input.overlayGeometry,
      {
        skipTitle: input.skipTitle,
        legendBelowImage: true,
      },
    );
    const bias = biasFromString(input.pattern.bias);
    const legendItemCount =
      input.legendItemCount ?? hybridLegendItemCount(bias);
    const legendBandHeight = hybridLegendBandHeight(legendItemCount);
    const svgMarkup = wrapHybridPatternSvg({
      basePngDataUrl,
      overlayBody,
      width: input.width,
      imageHeight: input.height,
      legendItemCount,
    });
    return {
      ok: true,
      svgMarkup,
      width: input.width,
      height: input.height + legendBandHeight,
      legendBandHeight,
    };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

async function handleCompositeBadge(
  input: CompositeBadgeWorkerInput,
): Promise<PatternCompositeWorkerResult> {
  try {
    const canvas = new OffscreenCanvas(input.bitmap.width, input.bitmap.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      input.bitmap.close();
      return { ok: false, reason: 'no_2d_context' };
    }
    ctx.drawImage(input.bitmap, 0, 0);
    input.bitmap.close();
    drawPatternBadgeFromLayout(ctx, input.layout);
    const blob = await canvas.convertToBlob({ type: 'image/png' });
    const pngBuffer = await blob.arrayBuffer();
    return { ok: true, pngBuffer };
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : String(error),
    };
  }
}

self.addEventListener(
  'message',
  (event: MessageEvent<WorkerRequestEnvelope>) => {
    const data = event.data;
    if (
      !data ||
      typeof data.requestId !== 'number' ||
      typeof data.type !== 'string'
    ) {
      return;
    }
    void (async () => {
      let result: PatternCompositeWorkerResult;
      if (data.type === 'buildHybridSvg') {
        result = await handleBuildHybridSvg(data as BuildHybridSvgWorkerInput);
      } else if (data.type === 'compositeBadge') {
        result = await handleCompositeBadge(data as CompositeBadgeWorkerInput);
      } else {
        result = { ok: false, reason: 'unknown_message_type' };
      }
      const response: PatternCompositeWorkerResponse = {
        requestId: data.requestId,
        result,
      };
      const transfer: Transferable[] = [];
      if (result.ok && 'pngBuffer' in result) {
        transfer.push(result.pngBuffer);
      }
      self.postMessage(response, transfer);
    })();
  },
);
