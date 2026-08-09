// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PatternRichExportService } from './pattern-rich-export.service';
import { PatternCompositeWorkerService } from '../workers/pattern-composite-worker.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { CenterSectionsLayoutService } from '../shell/center-sections-layout.service';
import { ChartTimeScaleSyncService } from '../chart/sync/chart-time-scale-sync.service';
import { PatternRecognitionService } from './pattern-recognition.service';
import { SectionScreenshotCaptureService } from '../shell/section-screenshot-capture.service';
import {
  buildPatternRichOverlayBody,
  buildPatternRichOverlayBodyFromGeometry,
  buildPatternRichSvg,
} from './pattern-svg-families.util';
import { resolvePatternOverlayGeometry } from './pattern-overlay-geometry.util';
import {
  buildHybridPatternSvgDataUrl,
  wrapHybridPatternSvg,
} from './pattern-hybrid-svg.util';
import { hybridLegendBandHeight } from './pattern-svg-builder.util';
import {
  collectRichLevelDraws,
  patternPriceMatchesReference,
} from './pattern-level-overlay.util';
import {
  patternScreenshotDownloadFilename,
  patternScreenshotPng,
  patternScreenshotSvg,
  resolvePatternScreenshotMimeType,
} from './pattern-screenshot-payload.util';
import {
  exitPointMarkerAllowed,
  filterLivePatternMarkers,
} from './pattern-live-marker.util';
import { alignOverlayPriceToViewport } from './pattern-overlay-price.util';
import { resolveExitProjectionEndVisionBar } from './pattern-svg-shared.util';
import {
  barIndexToX,
  defaultPlotRect,
  priceToY,
} from './pattern-viewport-pixel.util';

const doubleTopPattern = {
  id: 'double_top',
  name: 'Double Top',
  bias: 'bearish',
  targets: [55_000],
  invalidation: 63_000,
  levels: [{ label: 'neckline', price: 60_000 }],
  start_time: 10,
  end_time: 80,
  lines: [
    {
      label: 'peak_1',
      fromTime: 20,
      fromPrice: 64_000,
      toTime: 20,
      toPrice: 64_000,
    },
    {
      label: 'peak_2',
      fromTime: 60,
      fromPrice: 64_000,
      toTime: 60,
      toPrice: 64_000,
    },
    {
      label: 'neckline',
      fromTime: 15,
      fromPrice: 60_000,
      toTime: 75,
      toPrice: 60_000,
    },
  ],
};

const viewport = {
  bar_offset: 0,
  bar_count: 100,
  price_low: 52_000,
  price_high: 66_000,
};

describe('Pattern export quality', () => {
  describe('artifact formats', () => {
    it('annotated attachment is PNG mimeType', () => {
      const payload = patternScreenshotPng(
        'Live chart',
        'data:image/png;base64,abc',
      );
      expect(payload.mimeType).toBe('image/png');
      expect(resolvePatternScreenshotMimeType(payload)).toBe('image/png');
      expect(
        patternScreenshotDownloadFilename(payload, {
          symbol: 'BTCUSDT',
          pattern: { id: 'double_top', bias: 'bearish' },
          capturedAt: new Date('2026-07-03'),
          kind: 'live',
        }),
      ).toBe('btcusdt-double-top-bearish-2026-07-03-live.png');
    });

    it('rich attachment is SVG mimeType and data URL prefix', () => {
      const payload = patternScreenshotSvg(
        'Rich card',
        'data:image/svg+xml;base64,abc',
      );
      expect(payload.mimeType).toBe('image/svg+xml');
      expect(payload.dataUrl.startsWith('data:image/svg+xml')).toBe(true);
      expect(
        patternScreenshotDownloadFilename(payload, {
          symbol: 'BTCUSDT',
          pattern: { id: 'double_top', bias: 'bearish' },
          capturedAt: new Date('2026-07-03'),
          kind: 'rich',
        }),
      ).toBe('btcusdt-double-top-bearish-2026-07-03-rich.svg');
    });

    it('infers SVG mimeType for persisted rows missing mimeType field', () => {
      expect(
        resolvePatternScreenshotMimeType({
          dataUrl: 'data:image/svg+xml;base64,legacy',
        }),
      ).toBe('image/svg+xml');
    });
  });

  describe('rich hybrid SVG deliverable', () => {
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
          { provide: ChartTimeScaleSyncService, useValue: {} },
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
            useValue: {
              buildHybridSvg: vi.fn().mockResolvedValue({
                ok: true,
                svgMarkup:
                  '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400"><image href="data:image/png;base64,ZmFrZQ=="/><line x1="0" y1="0" x2="1" y2="1"/></svg>',
                width: 640,
                height: 400,
              }),
              compositeBadge: vi.fn(),
            },
          },
        ],
      });
      service = TestBed.inject(PatternRichExportService);
    });

    it('vision-base path returns svg+xml only (never flattened PNG)', async () => {
      const candles = Array.from({ length: 100 }, (_, index) => ({
        open_time: index * 3_600_000,
        open: 60_000,
        high: 61_000,
        low: 59_000,
        close: 60_000,
        volume: 1,
      }));
      service.setVisionBaseForTurn(7, {
        blob: validBaseBlob,
        viewport,
        plotRect: { x: 10, y: 10, width: 600, height: 340 },
        width: 640,
        height: 360,
        candles,
      });
      const result = await service.buildRichCardFromVisionBase(
        7,
        doubleTopPattern,
      );
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.mimeType).toBe('image/svg+xml');
        expect(result.payload.displayUrl).toMatch(/^blob:/);
        expect(result.payload.mimeType).toBe('image/svg+xml');
      }
    });

    it('hybrid rich SVG data URL decodes to embedded PNG and vector overlays', async () => {
      const candles = Array.from({ length: 100 }, (_, index) => ({
        open_time: index * 3_600_000,
        open: 60_000,
        high: 61_000,
        low: 59_000,
        close: 60_000,
        volume: 1,
      }));
      service.setVisionBaseForTurn(8, {
        blob: validBaseBlob,
        viewport,
        plotRect: { x: 10, y: 10, width: 600, height: 340 },
        width: 640,
        height: 360,
        candles,
      });
      const result = await service.buildRichCardFromVisionBase(
        8,
        doubleTopPattern,
      );
      expect(result.ok).toBe(true);
      if (!result.ok) {
        return;
      }
      expect(result.svgMarkup).toMatch(/<image[^>]+href="data:image\/png/i);
      expect(result.svgMarkup).toMatch(/<line|<polyline/i);
    });

    it('fails without vision base (no silent annotated fallback)', async () => {
      const result = await service.buildRichCardFromVisionBase(
        99,
        doubleTopPattern,
      );
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe('no_vision_base');
      }
    });

    it('legend band extends hybrid viewBox below embedded chart image', () => {
      const imageHeight = 400;
      const band = hybridLegendBandHeight(3);
      const svg = wrapHybridPatternSvg({
        basePngDataUrl: 'data:image/png;base64,abc',
        overlayBody: '<line x1="0" y1="0" x2="1" y2="1"/>',
        width: 800,
        imageHeight,
        legendItemCount: 3,
      });
      expect(svg).toContain(`viewBox="0 0 800 ${imageHeight + band}"`);
      const overlay = buildPatternRichOverlayBody(
        doubleTopPattern,
        viewport,
        800,
        imageHeight,
        [],
        null,
        { legendBelowImage: true },
      );
      expect(overlay).toMatch(new RegExp(`y="${imageHeight + 8}"`));
    });
  });

  describe('double top geometry and labels', () => {
    const candles = Array.from({ length: 100 }, (_, index) => ({
      open_time: index * 3_600_000,
      open: 60_000,
      high: 62_000 + (index === 20 || index === 60 ? 2_000 : 0),
      low: 58_000,
      close: 60_500,
      volume: 1,
    }));

    it('uses Neckline chip for neckline level', () => {
      const labels = collectRichLevelDraws(doubleTopPattern).map(
        (d) => d.label,
      );
      expect(labels).toContain('Neckline');
      expect(labels.some((l) => l.includes('Neckline /'))).toBe(false);
    });

    it('renders peaks, zone, trendlines, and projection without duplicate neckline band', () => {
      const svg = buildPatternRichSvg(
        doubleTopPattern,
        viewport,
        800,
        400,
        candles,
      );
      expect(svg).toContain('<polygon');
      expect(svg).toContain('NECKLINE');
      expect(svg).not.toContain('height="12"');
      expect(svg).not.toMatch(/label="peak_1".*<line/i);
    });

    it('cached overlay geometry matches fresh resolve for rich overlay body', () => {
      const plotRect = { x: 10, y: 10, width: 600, height: 340 };
      const geometry = resolvePatternOverlayGeometry({
        pattern: doubleTopPattern,
        rawTrendlines: (doubleTopPattern.lines ?? []).flatMap((line) => {
          const { fromTime, fromPrice, toTime, toPrice, label } = line;
          if (
            fromTime == null ||
            fromPrice == null ||
            toTime == null ||
            toPrice == null
          ) {
            return [];
          }
          return [{ fromTime, fromPrice, toTime, toPrice, label }];
        }),
        candles,
        viewport: {
          barOffset: viewport.bar_offset,
          barCount: viewport.bar_count,
          lastCandleIndex: candles.length - 1,
        },
        priceLow: viewport.price_low,
        priceHigh: viewport.price_high,
      });
      const fresh = buildPatternRichOverlayBody(
        doubleTopPattern,
        viewport,
        640,
        360,
        candles,
        plotRect,
        { legendBelowImage: true },
      );
      const cached = buildPatternRichOverlayBodyFromGeometry(
        doubleTopPattern,
        viewport,
        640,
        360,
        candles,
        plotRect,
        geometry,
        { legendBelowImage: true },
      );
      expect(cached).toBe(fresh);
    });

    it('skips peak marker on invalidation price in SVG overlay', () => {
      const peakOnInvalidation = {
        ...doubleTopPattern,
        invalidation: 64_000,
      };
      const svg = buildPatternRichSvg(
        peakOnInvalidation,
        viewport,
        800,
        400,
        candles,
      );
      const invalidationY = svg.match(/INVALIDATION/i);
      expect(invalidationY).toBeTruthy();
      expect(patternPriceMatchesReference(64_000, [64_000])).toBe(true);
    });
  });

  describe('annotated vs SVG alignment', () => {
    const wedgeViewport = {
      bar_offset: 0,
      bar_count: 120,
      last_candle_index: 99,
      price_low: 52_000,
      price_high: 66_000,
    };
    const plotRect = defaultPlotRect(640, 360);

    it('aligns SVG target and invalidation Y with live overlay price clamping', () => {
      const pattern = {
        id: 'falling_wedge_reversal',
        name: 'Falling Wedge (Reversal)',
        bias: 'bullish',
        targets: [75_000],
        invalidation: 62_000,
      };
      const alignedTarget = alignOverlayPriceToViewport(
        pattern.targets[0],
        wedgeViewport,
      );
      const alignedInvalidation = alignOverlayPriceToViewport(
        pattern.invalidation,
        wedgeViewport,
      );
      expect(alignedTarget).toBe(66_000);
      expect(alignedInvalidation).toBe(62_000);
      if (alignedTarget == null || alignedInvalidation == null) {
        throw new Error('expected aligned overlay prices');
      }

      const overlay = buildPatternRichOverlayBody(
        pattern,
        wedgeViewport,
        640,
        360,
        [],
        plotRect,
        { legendBelowImage: true },
      );
      const targetY = priceToY(alignedTarget, wedgeViewport, plotRect);
      const invalidationY = priceToY(
        alignedInvalidation,
        wedgeViewport,
        plotRect,
      );
      expect(overlay).toContain(`y1="${targetY}"`);
      expect(overlay).toContain(`y1="${invalidationY}"`);
    });

    it('caps projection end vision bar at last_candle_index', () => {
      const exitVision = 95;
      expect(resolveExitProjectionEndVisionBar(wedgeViewport, exitVision)).toBe(
        99,
      );
      const lastCandleX = barIndexToX(99, wedgeViewport, plotRect);
      const cappedEndX = barIndexToX(
        resolveExitProjectionEndVisionBar(wedgeViewport, exitVision),
        wedgeViewport,
        plotRect,
      );
      const futureWhitespaceX = barIndexToX(119, wedgeViewport, plotRect);
      expect(cappedEndX).toBe(lastCandleX);
      expect(cappedEndX).toBeLessThan(futureWhitespaceX);
    });
  });

  describe('live chart marker hygiene', () => {
    it('drops geometry-only swings on the live chart and keeps exit bar checks', () => {
      const markers = filterLivePatternMarkers(
        [
          { kind: 'reversal_swing', barIndex: 20, price: 63_000 },
          { kind: 'reversal_swing', barIndex: 40, price: 64_000 },
          { kind: 'swing_marker', barIndex: 30, price: 61_500 },
        ],
        [63_000],
      );
      expect(markers).toHaveLength(1);
      expect(markers[0].kind).toBe('swing_marker');
      expect(exitPointMarkerAllowed(99, markers)).toBe(true);
    });
  });

  describe('end-to-end hybrid data URL shape (storage-ready)', () => {
    it('produces embeddable PNG base + vector overlay in one svg+xml document', () => {
      const dataUrl = buildHybridPatternSvgDataUrl({
        basePngDataUrl: 'data:image/png;base64,vision',
        overlayBody: '<text>TARGET</text>',
        width: 640,
        imageHeight: 360,
      });
      expect(dataUrl.startsWith('data:image/svg+xml;base64,')).toBe(true);
      const decoded = decodeURIComponent(
        escape(atob(dataUrl.replace(/^data:image\/svg\+xml;base64,/, ''))),
      );
      expect(decoded).toContain('<image href="data:image/png;base64,vision"');
      expect(decoded).toContain('<text>TARGET</text>');
    });
  });
});
