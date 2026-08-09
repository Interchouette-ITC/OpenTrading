// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { PatternScreenshotPayload } from '../ai/conversation.service';
import type { ScreenshotImage } from '../shell/screenshot.service';
import { blobToDataUrl } from './pattern-hybrid-svg.util';

export type PatternScreenshotMimeType = 'image/png' | 'image/svg+xml';

export type PatternScreenshotArtifactKind = 'live' | 'rich' | 'saved';

export type PatternScreenshotDownloadPattern = {
  id?: string;
  name?: string;
  bias?: string;
};

export interface PatternScreenshotDownloadContext {
  pattern?: PatternScreenshotDownloadPattern;
  symbol?: string;
  capturedAt?: Date;
  kind?: PatternScreenshotArtifactKind;
}

/** Resolves mime type from payload metadata or data URL prefix. */
export function resolvePatternScreenshotMimeType(
  payload: Pick<PatternScreenshotPayload, 'dataUrl'> &
    Partial<Pick<PatternScreenshotPayload, 'mimeType'>>,
): PatternScreenshotMimeType {
  if (payload.mimeType) {
    return payload.mimeType;
  }
  if (payload.dataUrl.startsWith('data:image/svg+xml')) {
    return 'image/svg+xml';
  }
  return 'image/png';
}

/** Builds a PNG screenshot payload. */
export function patternScreenshotPng(
  label: string,
  dataUrl: string,
): PatternScreenshotPayload {
  return { label, dataUrl, mimeType: 'image/png' };
}

/** Builds an SVG screenshot payload. */
export function patternScreenshotSvg(
  label: string,
  dataUrl: string,
): PatternScreenshotPayload {
  return { label, dataUrl, mimeType: 'image/svg+xml' };
}

/** Reads a captured image blob into a PNG chat screenshot payload. */
export async function patternScreenshotPayloadFromImage(
  label: string,
  image: ScreenshotImage,
): Promise<PatternScreenshotPayload> {
  const dataUrl = await blobToDataUrl(image.blob);
  return patternScreenshotPng(label, dataUrl);
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatDownloadDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function inferArtifactKind(
  payload: PatternScreenshotPayload,
): PatternScreenshotArtifactKind {
  if (resolvePatternScreenshotMimeType(payload) === 'image/svg+xml') {
    return 'rich';
  }
  return 'live';
}

function artifactKindSlug(kind: PatternScreenshotArtifactKind): string {
  if (kind === 'rich') {
    return 'rich';
  }
  if (kind === 'saved') {
    return 'saved';
  }
  return 'live';
}

/** Extracts a pattern slug from a chat label suffix after an em dash. */
function patternSlugFromLabel(label: string): string | null {
  const dash = label.indexOf('—');
  if (dash < 0) {
    return null;
  }
  const suffix = label.slice(dash + 1).trim();
  if (!suffix) {
    return null;
  }
  const namePart = suffix.split('·')[0]?.trim() ?? suffix;
  const slug = slugify(namePart);
  return slug.length > 0 ? slug : null;
}

/** Builds a filesystem-safe download name for a pattern screenshot attachment. */
export function patternScreenshotDownloadFilename(
  payload: PatternScreenshotPayload,
  context?: PatternScreenshotDownloadContext,
): string {
  const ext =
    resolvePatternScreenshotMimeType(payload) === 'image/svg+xml'
      ? 'svg'
      : 'png';
  const kind = context?.kind ?? inferArtifactKind(payload);
  const parts: string[] = [];

  if (context?.symbol?.trim()) {
    parts.push(slugify(context.symbol));
  }

  const pattern = context?.pattern;
  if (pattern?.id?.trim()) {
    parts.push(slugify(pattern.id));
  } else if (pattern?.name?.trim()) {
    parts.push(slugify(pattern.name));
  } else {
    const fromLabel = patternSlugFromLabel(payload.label);
    if (fromLabel) {
      parts.push(fromLabel);
    }
  }

  if (pattern?.bias?.trim()) {
    parts.push(slugify(pattern.bias));
  }

  parts.push(formatDownloadDate(context?.capturedAt ?? new Date()));
  parts.push(artifactKindSlug(kind));

  const base =
    parts.filter((part) => part.length > 0).join('-') || 'pattern-chart';
  return `${base}.${ext}`;
}
