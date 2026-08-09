// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { SectionScreenshotCaptureService } from './section-screenshot-capture.service';
import { ScreenshotService } from './screenshot.service';
import { CenterSectionsLayoutService } from './center-sections-layout.service';
import { ChartSelectionService } from '../chart/load/chart-selection.service';
import { ChartIntervalService } from '../chart/load/chart-interval.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { ChartTimeScaleSyncService } from '../chart/sync/chart-time-scale-sync.service';
import { PatternRecognitionService } from '../pattern/pattern-recognition.service';
import { PatternCompositeWorkerService } from '../workers/pattern-composite-worker.service';

describe('SectionScreenshotCaptureService', () => {
  let service: SectionScreenshotCaptureService;
  let screenshotService: {
    captureElement: ReturnType<typeof vi.fn>;
    getSectionElement: ReturnType<typeof vi.fn>;
    buildPngFilename: ReturnType<typeof vi.fn>;
  };
  let anchorClick: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    anchorClick = vi.fn();
    const anchor = {
      href: '',
      download: '',
      rel: '',
      click: anchorClick,
      remove: vi.fn(),
    } as unknown as HTMLAnchorElement;
    vi.spyOn(document, 'createElement').mockReturnValue(anchor);
    vi.spyOn(document.body, 'appendChild').mockImplementation(() => anchor);
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:test');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);

    screenshotService = {
      captureElement: vi.fn().mockResolvedValue(new Blob(['png'])),
      getSectionElement: vi.fn().mockReturnValue(document.createElement('div')),
      buildPngFilename: vi.fn().mockReturnValue('Price-in-view-4h.png'),
    };

    TestBed.configureTestingModule({
      providers: [
        SectionScreenshotCaptureService,
        { provide: ScreenshotService, useValue: screenshotService },
        {
          provide: CenterSectionsLayoutService,
          useValue: {
            sections: vi
              .fn()
              .mockReturnValue([{ id: 'section-1', chartType: 'price' }]),
          },
        },
        {
          provide: ChartSelectionService,
          useValue: {
            selection: vi.fn().mockReturnValue({ symbol: 'BTCUSDT' }),
          },
        },
        {
          provide: ChartIntervalService,
          useValue: { apiInterval: vi.fn().mockReturnValue('4h') },
        },
        {
          provide: CenterOhlcLoadService,
          useValue: { data: vi.fn().mockReturnValue({ candles: [] }) },
        },
        { provide: ChartTimeScaleSyncService, useValue: {} },
        {
          provide: PatternRecognitionService,
          useValue: { getLatest: vi.fn() },
        },
        {
          provide: PatternCompositeWorkerService,
          useValue: { compositeBadge: vi.fn() },
        },
      ],
    });
    service = TestBed.inject(SectionScreenshotCaptureService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
  });

  it('downloadSectionSnapshot captures the section and triggers PNG download', async () => {
    await service.downloadSectionSnapshot('section-1');

    expect(screenshotService.getSectionElement).toHaveBeenCalledWith(
      'section-1',
    );
    expect(screenshotService.captureElement).toHaveBeenCalled();
    expect(screenshotService.buildPngFilename).toHaveBeenCalledWith(
      'Price (in view, 4h)',
    );
    expect(anchorClick).toHaveBeenCalled();
    expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  });

  it('downloadSectionSnapshot propagates capture errors', async () => {
    screenshotService.getSectionElement.mockReturnValue(null);
    const consoleError = vi
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);

    await expect(
      service.downloadSectionSnapshot('missing-section'),
    ).rejects.toThrow('Chart section missing-section is not visible');

    expect(anchorClick).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
