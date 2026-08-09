// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PatternRichExportService } from './pattern-rich-export.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import { ChartTimeScaleSyncService } from '../chart/sync/chart-time-scale-sync.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { SectionScreenshotCaptureService } from '../shell/section-screenshot-capture.service';
import { PatternCompositeWorkerService } from '../workers/pattern-composite-worker.service';

const hybridSvgMarkup =
  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><image href="data:image/png;base64,ZmFrZQ==" x="0" y="0" width="640" height="360" preserveAspectRatio="none"/><g>INVALIDATION</g></svg>';

function patternCompositeWorkerMock() {
  return {
    buildHybridSvg: vi.fn().mockResolvedValue({
      ok: true,
      svgMarkup: hybridSvgMarkup,
      width: 640,
      height: 400,
    }),
    compositeBadge: vi.fn(),
  };
}

describe('PatternRichExportService compositeFromInput', () => {
  let service: PatternRichExportService;

  const validBaseBlob = new Blob([new Uint8Array(6000).fill(1)], {
    type: 'image/png',
  });

  beforeEach(() => {
    class MockFileReader {
      result: string | ArrayBuffer | null =
        'data:image/png;base64,ZmFrZV9wbmctYmFzZQ==';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL(): void {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 640,
        height: 360,
        close: vi.fn(),
      }),
    );

    TestBed.configureTestingModule({
      providers: [
        PatternRichExportService,
        {
          provide: CenterOhlcLoadService,
          useValue: { data: vi.fn().mockReturnValue({ candles: [] }) },
        },
        {
          provide: CenterSectionsLayoutService,
          useValue: { patternRecoSectionId: vi.fn() },
        },
        {
          provide: ChartTimeScaleSyncService,
          useValue: {},
        },
        {
          provide: PatternRecognitionService,
          useValue: { getChartViewport: vi.fn() },
        },
        {
          provide: SectionScreenshotCaptureService,
          useValue: {
            measurePatternRecoPlotRect: vi.fn().mockReturnValue({
              x: 10,
              y: 10,
              width: 600,
              height: 340,
            }),
          },
        },
        {
          provide: PatternCompositeWorkerService,
          useValue: patternCompositeWorkerMock(),
        },
      ],
    });
    service = TestBed.inject(PatternRichExportService);
  });

  it('returns hybrid SVG when vision snapshot candles are provided', async () => {
    const candles = Array.from({ length: 80 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 100,
      high: 110,
      low: 90,
      close: 100,
      volume: 1,
    }));
    const result = await service.compositeFromInput({
      baseBlob: validBaseBlob,
      pattern: {
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
        targets: [100],
        invalidation: 110,
        lines: [
          {
            label: 'neckline',
            fromTime: 1,
            fromPrice: 100,
            toTime: 2,
            toPrice: 100,
          },
        ],
      },
      viewport: {
        bar_offset: 0,
        bar_count: 80,
        price_low: 90,
        price_high: 120,
      },
      candles,
      imageWidth: 640,
      imageHeight: 360,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.displayUrl).toMatch(/^blob:/);
      expect(result.mimeType).toBe('image/svg+xml');
      expect(result.label).toContain('Double Top');
      expect(result.svgMarkup).toContain('<image href="data:image/png;base64,');
      expect(result.svgMarkup).toContain('viewBox="0 0 640');
      expect(result.svgMarkup).toContain(
        'height="360" preserveAspectRatio="none"',
      );
      expect(result.svgMarkup).toContain('INVALIDATION');
    }
  });

  it('composites triangle overlay when candles are provided', async () => {
    const candles = Array.from({ length: 120 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 60_000 + index * 10,
      high: 61_000 + index * 10,
      low: 59_000 + index * 10,
      close: 60_500 + index * 10,
      volume: 1,
    }));
    const result = await service.compositeFromInput({
      baseBlob: validBaseBlob,
      pattern: {
        id: 'descending_triangle',
        name: 'Descending Triangle',
        bias: 'bearish',
        targets: [55_000],
        invalidation: 62_000,
        start_time: 10,
        end_time: 90,
        lines: [
          {
            label: 'upper',
            fromTime: 10,
            fromPrice: 65_000,
            toTime: 90,
            toPrice: 60_000,
          },
          {
            label: 'lower',
            fromTime: 20,
            fromPrice: 58_000,
            toTime: 90,
            toPrice: 56_000,
          },
        ],
      },
      viewport: {
        bar_offset: 0,
        bar_count: 100,
        price_low: 50_000,
        price_high: 70_000,
      },
      candles,
      imageWidth: 640,
      imageHeight: 360,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.mimeType).toBe('image/svg+xml');
    }
  });

  it('rejects tiny base blobs', async () => {
    const result = await service.compositeFromInput({
      baseBlob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }),
      pattern: {
        id: 'double_top',
        name: 'Double Top',
        bias: 'bearish',
      },
      viewport: {
        bar_offset: 0,
        bar_count: 80,
        price_low: 90,
        price_high: 120,
      },
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('base_image_empty');
    }
  });
});

describe('PatternRichExportService buildRichCardFromVisionBase', () => {
  let service: PatternRichExportService;

  const validBaseBlob = new Blob([new Uint8Array(6000).fill(1)], {
    type: 'image/png',
  });

  const viewport = {
    bar_offset: 0,
    bar_count: 80,
    price_low: 90,
    price_high: 120,
  };

  beforeEach(() => {
    class MockFileReader {
      result: string | ArrayBuffer | null =
        'data:image/png;base64,ZmFrZV9wbmctYmFzZQ==';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      readAsDataURL(): void {
        queueMicrotask(() => this.onload?.());
      }
    }
    vi.stubGlobal('FileReader', MockFileReader);
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 640,
        height: 360,
        close: vi.fn(),
      }),
    );

    TestBed.configureTestingModule({
      providers: [
        PatternRichExportService,
        {
          provide: CenterOhlcLoadService,
          useValue: { data: vi.fn().mockReturnValue({ candles: [] }) },
        },
        {
          provide: CenterSectionsLayoutService,
          useValue: { patternRecoSectionId: vi.fn() },
        },
        {
          provide: ChartTimeScaleSyncService,
          useValue: {},
        },
        {
          provide: PatternRecognitionService,
          useValue: { getChartViewport: vi.fn() },
        },
        {
          provide: SectionScreenshotCaptureService,
          useValue: {
            measurePatternRecoPlotRect: vi.fn().mockReturnValue({
              x: 10,
              y: 10,
              width: 600,
              height: 340,
            }),
          },
        },
        {
          provide: PatternCompositeWorkerService,
          useValue: patternCompositeWorkerMock(),
        },
      ],
    });
    service = TestBed.inject(PatternRichExportService);
  });

  it('returns no_vision_base when turn has no stored capture', async () => {
    const result = await service.buildRichCardFromVisionBase(99, {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('no_vision_base');
    }
  });

  it('composites from stored send-time vision base only', async () => {
    const candles = Array.from({ length: 80 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 100,
      high: 110,
      low: 90,
      close: 100,
      volume: 1,
    }));
    service.setVisionBaseForTurn(1, {
      blob: validBaseBlob,
      viewport,
      plotRect: { x: 10, y: 10, width: 600, height: 340 },
      width: 640,
      height: 360,
      candles,
    });
    const result = await service.buildRichCardFromVisionBase(1, {
      id: 'double_top',
      name: 'Double Top',
      bias: 'bearish',
      targets: [100],
      invalidation: 110,
      lines: [
        {
          label: 'neckline',
          fromTime: 1,
          fromPrice: 100,
          toTime: 2,
          toPrice: 100,
        },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.displayUrl).toMatch(/^blob:/);
      expect(result.mimeType).toBe('image/svg+xml');
    }
  });
});
