// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { capturePatternRecoAfterPaint } from './pattern-annotated-capture.util';
import type { ScreenshotImage } from '../shell/screenshot.service';

describe('capturePatternRecoAfterPaint', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      return setTimeout(() => cb(0), 0) as unknown as number;
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('flushes paint frames before capturing exactly once', async () => {
    const image: ScreenshotImage = {
      label: 'annotated',
      blob: new Blob(),
      origin: 'in view',
    };
    const capture = vi.fn().mockResolvedValue(image);

    const pending = capturePatternRecoAfterPaint(capture);
    await vi.runAllTimersAsync();
    const result = await pending;

    expect(result).toBe(image);
    expect(capture).toHaveBeenCalledTimes(1);
  });

  it('propagates capture errors without retrying', async () => {
    const capture = vi
      .fn()
      .mockRejectedValue(new Error('No chart canvas found in this section'));

    const pending = capturePatternRecoAfterPaint(capture);
    const expectation = expect(pending).rejects.toThrow(
      'No chart canvas found in this section',
    );
    await vi.runAllTimersAsync();
    await expectation;
    expect(capture).toHaveBeenCalledTimes(1);
  });
});
