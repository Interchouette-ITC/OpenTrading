// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  defaultLegendItems,
  hybridLegendBandHeight,
  svgGlowDefs,
  type SvgBias,
} from './pattern-svg-builder.util';

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;');
}

/** Encodes an SVG document as a base64 data URL. */
export function svgDocumentToDataUrl(svg: string): string {
  const encoded = btoa(unescape(encodeURIComponent(svg)));
  return `data:image/svg+xml;base64,${encoded}`;
}

/** True when a data URL is a hybrid pattern SVG with raster base and vectors. */
export function isHybridPatternSvgDataUrl(dataUrl: string): boolean {
  if (!dataUrl.startsWith('data:image/svg+xml')) {
    return false;
  }
  const comma = dataUrl.indexOf(',');
  if (comma < 0) {
    return false;
  }
  try {
    const svg = atob(dataUrl.slice(comma + 1));
    const hasBase = /<image[^>]+href="data:image\/png/i.test(svg);
    const hasVectors = /<line|<polyline|<path|<polygon|<circle|<rect/i.test(
      svg,
    );
    return hasBase && hasVectors;
  } catch {
    return false;
  }
}

/** Reads a blob as a data URL. */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('readAsDataURL failed'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('read failed'));
    reader.readAsDataURL(blob);
  });
}

export interface HybridPatternSvgInput {
  basePngDataUrl: string;
  overlayBody: string;
  width: number;
  imageHeight: number;
  legendItemCount?: number;
}

/** Wraps a vision PNG and vector overlay in one hybrid SVG document. */
export function wrapHybridPatternSvg(input: HybridPatternSvgInput): string {
  const legendItems =
    input.legendItemCount ?? defaultLegendItems('neutral').length;
  const bandHeight = hybridLegendBandHeight(legendItems);
  const totalHeight = input.imageHeight + bandHeight;
  const href = escapeXmlAttr(input.basePngDataUrl);
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${input.width}" height="${totalHeight}" viewBox="0 0 ${input.width} ${totalHeight}">
${svgGlowDefs()}
<image href="${href}" xlink:href="${href}" x="0" y="0" width="${input.width}" height="${input.imageHeight}" preserveAspectRatio="none"/>
<g>${input.overlayBody}</g>
</svg>`;
}

/** Builds a hybrid SVG data URL from a vision PNG and overlay markup. */
export function buildHybridPatternSvgDataUrl(
  input: HybridPatternSvgInput,
): string {
  return svgDocumentToDataUrl(wrapHybridPatternSvg(input));
}

/** Legend item count for a pattern bias (used to size the hybrid band). */
export function hybridLegendItemCount(bias: SvgBias): number {
  return defaultLegendItems(bias).length;
}

export interface HybridSvgDocumentSize {
  width: number;
  height: number;
}

/** Decodes a hybrid pattern SVG data URL to SVG markup. */
export function decodeHybridSvgDataUrl(dataUrl: string): string | null {
  if (!dataUrl.startsWith('data:image/svg+xml')) {
    return null;
  }
  const comma = dataUrl.indexOf(',');
  if (comma < 0) {
    return null;
  }
  try {
    const header = dataUrl.slice(0, comma);
    const payload = dataUrl.slice(comma + 1);
    if (header.includes(';base64')) {
      return decodeURIComponent(escape(atob(payload)));
    }
    return decodeURIComponent(payload);
  } catch {
    return null;
  }
}

/** Reads root width/height from a hybrid SVG data URL for layout sizing. */
export function parseHybridSvgDocumentSize(
  dataUrl: string,
): HybridSvgDocumentSize | null {
  const svg = decodeHybridSvgDataUrl(dataUrl);
  if (!svg) {
    return null;
  }
  const rootMatch = svg.match(/<svg\b[^>]*>/i);
  if (!rootMatch) {
    return null;
  }
  const root = rootMatch[0];
  const widthMatch = root.match(/\bwidth="(\d+(?:\.\d+)?)"/);
  const heightMatch = root.match(/\bheight="(\d+(?:\.\d+)?)"/);
  if (widthMatch && heightMatch) {
    const width = Number(widthMatch[1]);
    const height = Number(heightMatch[1]);
    if (width > 0 && height > 0) {
      return { width, height };
    }
  }
  const viewBoxMatch = root.match(
    /viewBox="\s*[\d.]+\s+[\d.]+\s+([\d.]+)\s+([\d.]+)\s*"/,
  );
  if (viewBoxMatch) {
    const width = Number(viewBoxMatch[1]);
    const height = Number(viewBoxMatch[2]);
    if (width > 0 && height > 0) {
      return { width, height };
    }
  }
  return null;
}

/** Maps hybrid SVG data URLs to blob URLs for img display and native save. */
export function hybridSvgDataUrlToBlobUrl(
  dataUrl: string,
  cache: Map<string, string>,
): string {
  const cached = cache.get(dataUrl);
  if (cached) {
    return cached;
  }
  const markup = decodeHybridSvgDataUrl(dataUrl);
  if (!markup) {
    return dataUrl;
  }
  const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  cache.set(dataUrl, blobUrl);
  return blobUrl;
}

/** Revokes blob URLs created by hybridSvgDataUrlToBlobUrl. */
export function revokeHybridSvgBlobUrlCache(cache: Map<string, string>): void {
  for (const url of cache.values()) {
    URL.revokeObjectURL(url);
  }
  cache.clear();
}
