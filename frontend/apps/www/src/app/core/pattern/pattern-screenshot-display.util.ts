// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { PatternScreenshotPayload } from '../ai/conversation.service';
import type { ConversationMessage } from '../ai/conversation.service';
import { blobToDataUrl, svgDocumentToDataUrl } from './pattern-hybrid-svg.util';

/** Resolves img src from displaySrc, displayUrl, or persisted dataUrl. */
export function patternScreenshotDisplaySrc(
  payload: PatternScreenshotPayload,
): string {
  if (payload.displaySrc) {
    return payload.displaySrc;
  }
  if (payload.displayUrl) {
    return payload.displayUrl;
  }
  return payload.dataUrl;
}

/** Builds CSS aspect-ratio from stored dimensions or null. */
export function patternScreenshotAspectRatio(
  payload: PatternScreenshotPayload,
): string | null {
  if (payload.width != null && payload.height != null && payload.width > 0) {
    return `${payload.width} / ${payload.height}`;
  }
  return null;
}

/** Creates a PNG payload with blob display URL; dataUrl filled before persist. */
export function patternScreenshotFromPngBuffer(
  label: string,
  buffer: ArrayBuffer,
  width?: number,
  height?: number,
): PatternScreenshotPayload {
  const blob = new Blob([buffer], { type: 'image/png' });
  const displayUrl = URL.createObjectURL(blob);
  return {
    label,
    mimeType: 'image/png',
    dataUrl: '',
    displayUrl,
    displaySrc: displayUrl,
    width,
    height,
  };
}

/** Creates an SVG payload from markup with blob display URL. */
export function patternScreenshotFromSvgMarkup(
  label: string,
  svgMarkup: string,
  width: number,
  height: number,
): PatternScreenshotPayload {
  const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
  const displayUrl = URL.createObjectURL(blob);
  return {
    label,
    mimeType: 'image/svg+xml',
    dataUrl: '',
    displayUrl,
    displaySrc: displayUrl,
    width,
    height,
  };
}

/** Encodes dataUrl from displayUrl when missing (before API persist). */
export async function ensurePatternScreenshotDataUrl(
  payload: PatternScreenshotPayload,
): Promise<PatternScreenshotPayload> {
  if (payload.dataUrl.length > 0) {
    return payload;
  }
  if (!payload.displayUrl) {
    return payload;
  }
  const response = await fetch(payload.displayUrl);
  const blob = await response.blob();
  const dataUrl = await blobToDataUrl(blob);
  return { ...payload, dataUrl };
}

/** Sets dataUrl on screenshot payloads that only have blobUrl. */
export async function ensureMessageScreenshotDataUrls(
  message: ConversationMessage,
): Promise<ConversationMessage> {
  let patternScreenshot = message.patternScreenshot;
  let patternScreenshotRich = message.patternScreenshotRich;
  let patternScreenshotAi = message.patternScreenshotAi;
  if (patternScreenshot && patternScreenshot.dataUrl.length === 0) {
    patternScreenshot = await ensurePatternScreenshotDataUrl(patternScreenshot);
  }
  if (patternScreenshotRich && patternScreenshotRich.dataUrl.length === 0) {
    patternScreenshotRich = await ensurePatternScreenshotDataUrl(
      patternScreenshotRich,
    );
  }
  if (patternScreenshotAi && patternScreenshotAi.dataUrl.length === 0) {
    patternScreenshotAi =
      await ensurePatternScreenshotDataUrl(patternScreenshotAi);
  }
  if (
    patternScreenshot === message.patternScreenshot &&
    patternScreenshotRich === message.patternScreenshotRich &&
    patternScreenshotAi === message.patternScreenshotAi
  ) {
    return message;
  }
  return {
    ...message,
    ...(patternScreenshot && { patternScreenshot }),
    ...(patternScreenshotRich && { patternScreenshotRich }),
    ...(patternScreenshotAi && { patternScreenshotAi }),
  };
}

/** Encodes SVG markup as a hybrid data URL for persistence when only markup exists. */
export function svgMarkupToDataUrl(svgMarkup: string): string {
  return svgDocumentToDataUrl(svgMarkup);
}
