// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { ScreenshotService, type ScreenshotImage } from './screenshot.service';

describe('ScreenshotService ZIP export', () => {
  it('creates a ZIP with sanitized, unique PNG names and the original bytes', async () => {
    const service = new ScreenshotService();
    const images: ScreenshotImage[] = [
      { label: 'Price / BTC', blob: new Blob(['first']), origin: 'in view' },
      { label: 'Price / BTC', blob: new Blob(['second']), origin: 'from data' },
      { label: '!!!', blob: new Blob(['third']), origin: 'in view' },
      { label: 'image', blob: new Blob(['fourth']), origin: 'in view' },
    ];

    const archive = await service.buildZip(images);
    expect(archive.type).toBe('application/zip');
    const files = unzipSync(new Uint8Array(await archive.arrayBuffer()));
    expect(Object.keys(files)).toEqual([
      'Price-BTC.png',
      'Price-BTC-1.png',
      'image.png',
      'image-1.png',
    ]);
    expect(Object.values(files).map((file) => strFromU8(file))).toEqual([
      'first',
      'second',
      'third',
      'fourth',
    ]);
  });

  it('creates a valid empty ZIP when no images are supplied', async () => {
    const archive = await new ScreenshotService().buildZip([]);
    expect(Object.keys(unzipSync(new Uint8Array(await archive.arrayBuffer())))).toEqual([]);
  });
});
