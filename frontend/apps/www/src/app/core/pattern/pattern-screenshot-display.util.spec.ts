// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import { wrapHybridPatternSvg } from './pattern-hybrid-svg.util';
import {
  patternScreenshotSvg,
  resolvePatternScreenshotMimeType,
} from './pattern-screenshot-payload.util';

describe('pattern-screenshot-payload rich SVG display', () => {
  it('resolves SVG mime type from payload', () => {
    const payload = patternScreenshotSvg('Rich', 'data:image/svg+xml,<svg/>');
    expect(resolvePatternScreenshotMimeType(payload)).toBe('image/svg+xml');
  });

  it('keeps SVG data URL on payload (no blob indirection)', () => {
    const payload = patternScreenshotSvg(
      'Rich',
      'data:image/svg+xml;base64,PHN2Zy8+',
    );
    expect(payload.dataUrl).toBe('data:image/svg+xml;base64,PHN2Zy8+');
    expect(payload.dataUrl.startsWith('blob:')).toBe(false);
  });
});

describe('pattern-hybrid-svg nested raster', () => {
  it('embeds PNG base with xlink href for WebKit', () => {
    const tinyPng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const svg = wrapHybridPatternSvg({
      basePngDataUrl: tinyPng,
      overlayBody: '<circle cx="1" cy="1" r="1"/>',
      width: 100,
      imageHeight: 80,
    });
    expect(svg).toContain('xmlns:xlink="http://www.w3.org/1999/xlink"');
    expect(svg).toContain('href="data:image/png;base64,');
    expect(svg).toContain('xlink:href="data:image/png;base64,');
  });
});
