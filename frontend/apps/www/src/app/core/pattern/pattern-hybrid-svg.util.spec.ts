// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  buildHybridPatternSvgDataUrl,
  decodeHybridSvgDataUrl,
  hybridSvgDataUrlToBlobUrl,
  isHybridPatternSvgDataUrl,
  parseHybridSvgDocumentSize,
  revokeHybridSvgBlobUrlCache,
  svgDocumentToDataUrl,
  wrapHybridPatternSvg,
} from './pattern-hybrid-svg.util';
import { hybridLegendBandHeight } from './pattern-svg-builder.util';

describe('pattern-hybrid-svg.util', () => {
  it('extends viewBox height for legend band below chart image', () => {
    const svg = wrapHybridPatternSvg({
      basePngDataUrl: 'data:image/png;base64,abc',
      overlayBody: '<line x1="0" y1="0" x2="10" y2="10"/>',
      width: 800,
      imageHeight: 400,
      legendItemCount: 3,
    });
    const band = hybridLegendBandHeight(3);
    expect(svg).toContain(`viewBox="0 0 800 ${400 + band}"`);
    expect(svg).toContain('height="400"');
    expect(svg).toContain('<image href="data:image/png;base64,abc"');
  });

  it('encodes SVG as image/svg+xml data URL', () => {
    const dataUrl = svgDocumentToDataUrl(
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>',
    );
    expect(dataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
    const decoded = decodeURIComponent(
      escape(atob(dataUrl.replace(/^data:image\/svg\+xml;base64,/, ''))),
    );
    expect(decoded).toContain('<svg');
  });

  it('buildHybridPatternSvgDataUrl embeds overlay markup', () => {
    const dataUrl = buildHybridPatternSvgDataUrl({
      basePngDataUrl: 'data:image/png;base64,xyz',
      overlayBody: '<text x="1" y="2">TARGET</text>',
      width: 640,
      imageHeight: 360,
    });
    const decoded = decodeURIComponent(
      escape(atob(dataUrl.replace(/^data:image\/svg\+xml;base64,/, ''))),
    );
    expect(decoded).toContain('<text x="1" y="2">TARGET</text>');
    expect(decoded).toContain('<g><text');
  });

  it('isHybridPatternSvgDataUrl requires embedded PNG and vector markup', () => {
    const valid = buildHybridPatternSvgDataUrl({
      basePngDataUrl: 'data:image/png;base64,xyz',
      overlayBody: '<line x1="0" y1="0" x2="10" y2="10"/>',
      width: 640,
      imageHeight: 360,
    });
    expect(isHybridPatternSvgDataUrl(valid)).toBe(true);
    expect(isHybridPatternSvgDataUrl('data:image/png;base64,abc')).toBe(false);
  });

  it('decodeHybridSvgDataUrl returns SVG markup from data URL', () => {
    const dataUrl = buildHybridPatternSvgDataUrl({
      basePngDataUrl: 'data:image/png;base64,xyz',
      overlayBody: '<line x1="0" y1="0" x2="10" y2="10"/>',
      width: 640,
      imageHeight: 360,
    });
    const markup = decodeHybridSvgDataUrl(dataUrl);
    expect(markup).toContain('<svg');
    expect(markup).toContain('<line x1="0" y1="0" x2="10" y2="10"/>');
    expect(decodeHybridSvgDataUrl('data:image/png;base64,abc')).toBeNull();
  });

  it('parseHybridSvgDocumentSize reads root dimensions from data URL', () => {
    const dataUrl = buildHybridPatternSvgDataUrl({
      basePngDataUrl: 'data:image/png;base64,xyz',
      overlayBody: '<line x1="0" y1="0" x2="10" y2="10"/>',
      width: 800,
      imageHeight: 400,
      legendItemCount: 3,
    });
    const size = parseHybridSvgDocumentSize(dataUrl);
    expect(size).not.toBeNull();
    expect(size?.width).toBe(800);
    expect(size?.height).toBe(400 + hybridLegendBandHeight(3));
  });

  it('hybridSvgDataUrlToBlobUrl returns blob URL and reuses cache', () => {
    const dataUrl = buildHybridPatternSvgDataUrl({
      basePngDataUrl: 'data:image/png;base64,xyz',
      overlayBody: '<line x1="0" y1="0" x2="10" y2="10"/>',
      width: 640,
      imageHeight: 360,
    });
    const cache = new Map<string, string>();
    const blobUrl = hybridSvgDataUrlToBlobUrl(dataUrl, cache);
    expect(blobUrl).toMatch(/^blob:/);
    expect(hybridSvgDataUrlToBlobUrl(dataUrl, cache)).toBe(blobUrl);
    revokeHybridSvgBlobUrlCache(cache);
  });
});
