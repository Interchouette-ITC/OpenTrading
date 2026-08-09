// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  patternScreenshotDownloadFilename,
  patternScreenshotPayloadFromImage,
  patternScreenshotPng,
  patternScreenshotSvg,
} from './pattern-screenshot-payload.util';
import type { ScreenshotImage } from '../shell/screenshot.service';

describe('pattern-screenshot-payload.util', () => {
  const capturedAt = new Date('2026-07-03T12:00:00');

  it('builds a PNG payload from a captured image', async () => {
    const image: ScreenshotImage = {
      label: 'ignored',
      blob: new Blob(['abc'], { type: 'image/png' }),
      origin: 'in view',
    };
    const payload = await patternScreenshotPayloadFromImage('Annotated', image);
    expect(payload.label).toBe('Annotated');
    expect(payload.mimeType).toBe('image/png');
    expect(payload.dataUrl.startsWith('data:')).toBe(true);
  });

  it('names rich SVG with symbol, pattern id, bias, date, and kind', () => {
    const payload = patternScreenshotSvg(
      'Annotated chart — Double Top · Bearish',
      'data:image/svg+xml;base64,abc',
    );
    expect(
      patternScreenshotDownloadFilename(payload, {
        symbol: 'BTCUSDT',
        pattern: { id: 'double_top', name: 'Double Top', bias: 'bearish' },
        capturedAt,
        kind: 'rich',
      }),
    ).toBe('btcusdt-double-top-bearish-2026-07-03-rich.svg');
  });

  it('names live PNG with symbol and pattern metadata', () => {
    const payload = patternScreenshotPng(
      'Plan + Pattern reco (annotated) — Double Top · Bearish',
      'data:image/png;base64,abc',
    );
    expect(
      patternScreenshotDownloadFilename(payload, {
        symbol: 'ETHUSDT',
        pattern: { id: 'double_top', name: 'Double Top', bias: 'bearish' },
        capturedAt,
        kind: 'live',
      }),
    ).toBe('ethusdt-double-top-bearish-2026-07-03-live.png');
  });

  it('falls back to label parsing when pattern metadata is missing', () => {
    const payload = patternScreenshotPng(
      'Plan + Pattern reco (annotated) — Descending Triangle · Bearish',
      'data:image/png;base64,abc',
    );
    expect(
      patternScreenshotDownloadFilename(payload, {
        capturedAt,
        kind: 'live',
      }),
    ).toBe('descending-triangle-2026-07-03-live.png');
  });

  it('uses saved kind for library screenshots', () => {
    expect(
      patternScreenshotDownloadFilename(
        patternScreenshotPng('Saved pattern', 'data:image/png;base64,x'),
        {
          symbol: 'BTCUSDT',
          pattern: { name: 'Head and Shoulders', bias: 'bearish' },
          capturedAt,
          kind: 'saved',
        },
      ),
    ).toBe('btcusdt-head-and-shoulders-bearish-2026-07-03-saved.png');
  });
});
