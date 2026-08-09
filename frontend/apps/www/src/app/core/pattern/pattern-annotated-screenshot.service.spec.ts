// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PatternAnnotatedScreenshotService } from './pattern-annotated-screenshot.service';
import { ScreenshotCrossWindowService } from '../shell/screenshot-cross-window.service';
import { SectionScreenshotCaptureService } from '../shell/section-screenshot-capture.service';
import type { ScreenshotImage } from '../shell/screenshot.service';

describe('PatternAnnotatedScreenshotService', () => {
  let service: PatternAnnotatedScreenshotService;
  let screenshotCrossWindow: {
    capturePatternRecoForSend: ReturnType<typeof vi.fn>;
    capturePatternRecoAnnotated: ReturnType<typeof vi.fn>;
  };
  const image: ScreenshotImage = {
    label: 'annotated',
    blob: new Blob(['x']),
    origin: 'in view',
  };

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      setTimeout(() => cb(0), 0);
      return 1;
    });
    TestBed.configureTestingModule({
      providers: [
        PatternAnnotatedScreenshotService,
        {
          provide: SectionScreenshotCaptureService,
          useValue: {
            capturePatternRecoSectionInView: vi.fn().mockResolvedValue(image),
          },
        },
        {
          provide: ScreenshotCrossWindowService,
          useValue: {
            capturePatternRecoForSend: vi.fn(),
            capturePatternRecoAnnotated: vi.fn().mockResolvedValue(image),
          },
        },
      ],
    });
    service = TestBed.inject(PatternAnnotatedScreenshotService);
    screenshotCrossWindow = TestBed.inject(
      ScreenshotCrossWindowService,
    ) as unknown as typeof screenshotCrossWindow;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns not_in_view without painting or capturing', async () => {
    const paint = vi.fn();
    const capture = vi.fn();
    const result = await service.run({
      label: 'x',
      inView: false,
      drawable: { overlays: 2, trendlines: 1 },
      paint,
      capture,
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('not_in_view');
    expect(paint).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it('skips capture when nothing is drawable', async () => {
    const paint = vi.fn();
    const capture = vi.fn();
    const result = await service.run({
      label: 'x',
      inView: true,
      drawable: { overlays: 0, trendlines: 0 },
      paint,
      capture,
    });

    expect(result.ok).toBe(true);
    expect(result.payload).toBeUndefined();
    expect(paint).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
  });

  it('does not capture when paint fails', async () => {
    const capture = vi.fn();
    const result = await service.run({
      label: 'x',
      inView: true,
      drawable: { overlays: 2, trendlines: 0 },
      paint: vi.fn().mockResolvedValue({ ok: false, reason: 'overlay_failed' }),
      capture,
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('overlay_failed');
    expect(capture).not.toHaveBeenCalled();
  });

  it('paints then captures once and builds a payload', async () => {
    const capture = vi.fn().mockResolvedValue(image);
    const result = await service.run({
      label: 'Annotated',
      inView: true,
      drawable: { overlays: 2, trendlines: 1 },
      paint: vi.fn().mockResolvedValue({ ok: true }),
      capture,
    });

    expect(result.ok).toBe(true);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(result.payload?.label).toBe('Annotated');
    expect(result.payload?.mimeType).toBe('image/png');
    expect(result.buffer).toBeUndefined();
  });

  it('includes an ArrayBuffer when requested', async () => {
    const result = await service.run(
      {
        label: 'Annotated',
        inView: true,
        drawable: { overlays: 1, trendlines: 0 },
        paint: vi.fn().mockResolvedValue({ ok: true }),
        capture: vi.fn().mockResolvedValue(image),
      },
      { includeBuffer: true },
    );

    expect(result.ok).toBe(true);
    expect(result.buffer).toBeInstanceOf(ArrayBuffer);
  });

  it('fails with the capture error without retrying', async () => {
    const capture = vi
      .fn()
      .mockRejectedValue(new Error('No chart canvas found in this section'));
    const result = await service.run({
      label: 'x',
      inView: true,
      drawable: { overlays: 1, trendlines: 0 },
      paint: vi.fn().mockResolvedValue({ ok: true }),
      capture,
    });

    expect(result.ok).toBe(false);
    expect(result.reason).toBe('No chart canvas found in this section');
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('captureForChatWindow uses annotated capture without send reset', async () => {
    await service.captureForChatWindow();

    expect(
      screenshotCrossWindow.capturePatternRecoAnnotated,
    ).toHaveBeenCalledTimes(1);
    expect(
      screenshotCrossWindow.capturePatternRecoForSend,
    ).not.toHaveBeenCalled();
  });
});
