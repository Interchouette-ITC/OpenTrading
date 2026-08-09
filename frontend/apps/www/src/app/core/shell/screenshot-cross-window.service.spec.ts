// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { ScreenshotCrossWindowService } from './screenshot-cross-window.service';
import { ScreenshotService } from './screenshot.service';
import { ChartTimeScaleSyncService } from '../chart/sync/chart-time-scale-sync.service';
import { SectionScreenshotCaptureService } from './section-screenshot-capture.service';
import { ScreenshotListUiService } from './screenshot-list-ui.service';
import { PatternRecognitionService } from '../pattern/pattern-recognition.service';
import { PatternOverlayPaintDriver } from '../pattern/pattern-overlay-paint-driver.service';
import { postMessageTargetOrigin } from '../constants/api.constants';

describe('ScreenshotCrossWindowService local pattern reco capture', () => {
  let service: ScreenshotCrossWindowService;
  let patternRecognition: { clear: ReturnType<typeof vi.fn> };
  let patternOverlayPaintDriver: { flushPaint: ReturnType<typeof vi.fn> };
  let sectionScreenshotCapture: {
    capturePatternRecoSectionInView: ReturnType<typeof vi.fn>;
  };
  const originalOpener = window.opener;

  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      setTimeout(() => cb(0), 0);
      return 1;
    });
    Object.defineProperty(window, 'opener', {
      configurable: true,
      value: null,
    });
    patternRecognition = { clear: vi.fn() };
    patternOverlayPaintDriver = { flushPaint: vi.fn() };
    sectionScreenshotCapture = {
      capturePatternRecoSectionInView: vi.fn().mockResolvedValue({
        label: 'pattern reco',
        blob: new Blob(['png'], { type: 'image/png' }),
      }),
    };
    TestBed.configureTestingModule({
      providers: [
        ScreenshotCrossWindowService,
        {
          provide: ScreenshotService,
          useValue: { getStoredImages: vi.fn().mockReturnValue([]) },
        },
        {
          provide: ChartTimeScaleSyncService,
          useValue: { getVisibleLogicalRange: vi.fn() },
        },
        {
          provide: SectionScreenshotCaptureService,
          useValue: sectionScreenshotCapture,
        },
        {
          provide: ScreenshotListUiService,
          useValue: { requestOpen: vi.fn() },
        },
        { provide: PatternRecognitionService, useValue: patternRecognition },
        {
          provide: PatternOverlayPaintDriver,
          useValue: patternOverlayPaintDriver,
        },
      ],
    });
    service = TestBed.inject(ScreenshotCrossWindowService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(window, 'opener', {
      configurable: true,
      value: originalOpener,
    });
  });

  it('clears overlay state and flushes paint before local send capture', async () => {
    await service.capturePatternRecoForSend();

    expect(patternRecognition.clear).toHaveBeenCalledTimes(1);
    expect(patternOverlayPaintDriver.flushPaint).toHaveBeenCalledTimes(1);
    expect(
      sectionScreenshotCapture.capturePatternRecoSectionInView,
    ).toHaveBeenCalledTimes(1);
    expect(patternRecognition.clear.mock.invocationCallOrder[0]).toBeLessThan(
      patternOverlayPaintDriver.flushPaint.mock.invocationCallOrder[0],
    );
    expect(
      patternOverlayPaintDriver.flushPaint.mock.invocationCallOrder[0],
    ).toBeLessThan(
      sectionScreenshotCapture.capturePatternRecoSectionInView.mock
        .invocationCallOrder[0],
    );
  });

  it('does not reset overlays before annotated capture', async () => {
    await service.capturePatternRecoAnnotated();

    expect(patternRecognition.clear).not.toHaveBeenCalled();
    expect(patternOverlayPaintDriver.flushPaint).not.toHaveBeenCalled();
    expect(
      sectionScreenshotCapture.capturePatternRecoSectionInView,
    ).toHaveBeenCalledTimes(1);
  });
});

describe('ScreenshotCrossWindowService capture queue', () => {
  let service: ScreenshotCrossWindowService;
  const originalOpener = window.opener;

  beforeEach(() => {
    Object.defineProperty(window, 'opener', {
      configurable: true,
      value: { closed: false, postMessage: vi.fn() },
    });
    TestBed.configureTestingModule({
      providers: [
        ScreenshotCrossWindowService,
        {
          provide: ScreenshotService,
          useValue: { getStoredImages: vi.fn().mockReturnValue([]) },
        },
        {
          provide: ChartTimeScaleSyncService,
          useValue: { getVisibleLogicalRange: vi.fn() },
        },
        {
          provide: SectionScreenshotCaptureService,
          useValue: {
            capturePatternRecoSectionInView: vi.fn(),
          },
        },
        {
          provide: ScreenshotListUiService,
          useValue: { requestOpen: vi.fn() },
        },
        {
          provide: PatternRecognitionService,
          useValue: { clear: vi.fn() },
        },
        {
          provide: PatternOverlayPaintDriver,
          useValue: { flushPaint: vi.fn() },
        },
      ],
    });
    service = TestBed.inject(ScreenshotCrossWindowService);
  });

  afterEach(() => {
    Object.defineProperty(window, 'opener', {
      configurable: true,
      value: originalOpener,
    });
  });

  it('assigns distinct requestIds for concurrent popup capture requests', async () => {
    const postMessage = window.opener?.postMessage as ReturnType<typeof vi.fn>;
    const first = service.capturePatternRecoForSend();
    const second = service.capturePatternRecoForSend();
    const captureCalls = postMessage.mock.calls.filter(
      (call) => call[0]?.kind === 'REQUEST_CAPTURE_SECTION',
    );
    expect(captureCalls).toHaveLength(2);
    const firstId = captureCalls[0][0].requestId;
    const secondId = captureCalls[1][0].requestId;
    expect(firstId).not.toBe(secondId);

    const buffer = new ArrayBuffer(8);
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'screenshot-sync',
          kind: 'CAPTURE_SECTION_RESULT',
          requestId: secondId,
          image: { label: 'second', buffer },
        },
        origin: window.location.origin,
      }),
    );

    await expect(second).resolves.toEqual(
      expect.objectContaining({ label: 'second' }),
    );
    window.dispatchEvent(
      new MessageEvent('message', {
        data: {
          type: 'screenshot-sync',
          kind: 'CAPTURE_SECTION_RESULT',
          requestId: firstId,
          image: { label: 'first', buffer },
        },
        origin: window.location.origin,
      }),
    );
    await expect(first).resolves.toEqual(
      expect.objectContaining({ label: 'first' }),
    );
    expect(captureCalls[0][1]).toBe(postMessageTargetOrigin());
  });
});
