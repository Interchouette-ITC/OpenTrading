// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  PATTERN_SHAPE_BEARISH_COLOR,
  PATTERN_SHAPE_BULLISH_COLOR,
  PATTERN_SHAPE_NEUTRAL_COLOR,
} from '../constants/colors';

export interface PatternScreenshotBadge {
  name: string;
  bias: string;
}

export interface PatternBadgeDisplay {
  title: string;
  biasLabel: string;
  biasColor: string;
}

export interface PatternBadgeLayout {
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  titleX: number;
  biasX: number;
  textY: number;
  display: PatternBadgeDisplay;
  scale: number;
}

let measureCtx: CanvasRenderingContext2D | null = null;

function badgeMeasureContext(): CanvasRenderingContext2D | null {
  if (measureCtx) {
    return measureCtx;
  }
  if (typeof document === 'undefined') {
    return null;
  }
  const canvas = document.createElement('canvas');
  measureCtx = canvas.getContext('2d');
  return measureCtx;
}

/** Computes badge box and text positions for canvas burn-in and SVG title. */
export function computePatternBadgeLayout(
  canvasWidth: number,
  display: PatternBadgeDisplay,
  ctx?: CanvasRenderingContext2D,
): PatternBadgeLayout {
  const scale = Math.max(1, canvasWidth / 640);
  const padX = 10 * scale;
  const padY = 6 * scale;
  const gap = 8 * scale;
  const fontSizeTitle = Math.round(12 * scale);
  const fontSizeBias = Math.round(11 * scale);
  const top = 8 * scale;
  const measure = ctx ?? badgeMeasureContext();
  let titleWidth = display.title.length * 7.2 * scale;
  let biasWidth = display.biasLabel.length * 6.5 * scale;
  if (measure) {
    measure.font = `600 ${fontSizeTitle}px system-ui, -apple-system, Segoe UI, sans-serif`;
    titleWidth = measure.measureText(display.title).width;
    measure.font = `500 ${fontSizeBias}px system-ui, -apple-system, Segoe UI, sans-serif`;
    biasWidth = measure.measureText(display.biasLabel).width;
  }
  const boxW = padX * 2 + titleWidth + gap + biasWidth;
  const boxH = Math.max(fontSizeTitle, fontSizeBias) + padY * 2;
  const boxX = (canvasWidth - boxW) / 2;
  const textY = top + boxH / 2;
  return {
    boxX,
    boxY: top,
    boxW,
    boxH,
    titleX: boxX + padX,
    biasX: boxX + padX + titleWidth + gap,
    textY,
    display,
    scale,
  };
}

/** Normalizes pattern name and bias for on-chart and screenshot badges. */
export function formatPatternBadgeDisplay(
  name: string,
  bias: string | undefined,
): PatternBadgeDisplay {
  const normalizedBias = (bias ?? 'neutral').toLowerCase();
  let biasColor: string = PATTERN_SHAPE_NEUTRAL_COLOR;
  if (normalizedBias === 'bullish') {
    biasColor = PATTERN_SHAPE_BULLISH_COLOR;
  } else if (normalizedBias === 'bearish') {
    biasColor = PATTERN_SHAPE_BEARISH_COLOR;
  }
  return {
    title: name.trim().toUpperCase(),
    biasLabel: normalizedBias,
    biasColor,
  };
}

function roundedRect(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/** Draws the pattern title badge using a precomputed layout. */
export function drawPatternBadgeFromLayout(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  layout: PatternBadgeLayout,
): void {
  const display = layout.display;
  const radius = 4 * layout.scale;

  ctx.save();
  roundedRect(ctx, layout.boxX, layout.boxY, layout.boxW, layout.boxH, radius);
  ctx.fillStyle = 'rgba(15, 17, 23, 0.88)';
  ctx.fill();
  ctx.strokeStyle = display.biasColor;
  ctx.lineWidth = Math.max(1, layout.scale);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(12 * layout.scale)}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(display.title, layout.titleX, layout.textY);
  ctx.font = `500 ${Math.round(11 * layout.scale)}px system-ui, -apple-system, Segoe UI, sans-serif`;
  ctx.fillStyle = display.biasColor;
  ctx.fillText(display.biasLabel, layout.biasX, layout.textY);
  ctx.restore();
}

/** Draws the pattern title badge at the top center of a 2D canvas context. */
export function drawPatternBadgeOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  badge: PatternScreenshotBadge,
): void {
  const display = formatPatternBadgeDisplay(badge.name, badge.bias);
  const layout = computePatternBadgeLayout(canvasWidth, display, ctx);
  drawPatternBadgeFromLayout(ctx, layout);
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))),
      'image/png',
      1,
    );
  });
}

/** Builds badge layout on main thread for worker or fallback composite. */
export function resolvePatternBadgeLayout(
  canvasWidth: number,
  badge: PatternScreenshotBadge,
): PatternBadgeLayout {
  const display = formatPatternBadgeDisplay(badge.name, badge.bias);
  return computePatternBadgeLayout(
    canvasWidth,
    display,
    badgeMeasureContext() ?? undefined,
  );
}

/** Burns the pattern badge into a chart screenshot blob (main-thread fallback). */
export async function compositePatternBadgeOnChartBlob(
  blob: Blob,
  badge: PatternScreenshotBadge,
): Promise<Blob> {
  if (!badge.name.trim()) {
    return blob;
  }
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return blob;
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const layout = resolvePatternBadgeLayout(canvas.width, badge);
  drawPatternBadgeFromLayout(ctx, layout);
  return canvasToBlob(canvas);
}
