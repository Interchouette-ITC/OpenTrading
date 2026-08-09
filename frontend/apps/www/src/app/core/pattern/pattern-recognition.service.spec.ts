// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { PatternRecognitionService } from './pattern-recognition.service';
import type { PatternPayload } from '../ai/llm-chat.service';
import type { TradingPlanPayload } from '../ai/conversation.service';

function samplePayload(): PatternPayload {
  return {
    patterns: [
      {
        id: 'rectangle_range',
        name: 'Rectangle',
        bias: 'neutral',
        confidence: 0.8,
        targets: [100, 110],
        invalidation: 90,
        levels: [{ label: 'support', price: 95 }],
        lines: [
          {
            label: 'upper',
            fromTime: 1,
            fromPrice: 100,
            toTime: 2,
            toPrice: 100,
          },
        ],
      },
    ],
  };
}

describe('PatternRecognitionService', () => {
  let service: PatternRecognitionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [PatternRecognitionService],
    });
    service = TestBed.inject(PatternRecognitionService);
  });

  it('includes structure level on live overlays when shape lines duplicate it', () => {
    service.setLatest({
      patterns: [
        {
          id: 'double_top',
          name: 'Double Top',
          bias: 'bearish',
          targets: [58_800],
          invalidation: 66_436,
          levels: [{ label: 'resistance', price: 62_622 }],
          lines: [
            {
              label: 'resistance',
              fromTime: 40,
              fromPrice: 62_622,
              toTime: 99,
              toPrice: 62_622,
            },
          ],
        },
      ],
    });
    const overlays = service.getRecoOverlays();
    expect(overlays).toEqual(
      expect.arrayContaining([
        {
          price: 62_622,
          kind: 'level',
          source: 'reco',
          axisLabel: 'Resistance',
        },
      ]),
    );
  });

  it('countDrawableElementsForPayload matches drawable counts without setLatest', () => {
    const counts = service.countDrawableElementsForPayload(samplePayload());
    expect(counts.overlays).toBe(4);
    expect(counts.trendlines).toBe(1);
    expect(service.countDrawableElements()).toEqual({
      overlays: 0,
      trendlines: 0,
    });
  });

  it('countDrawableElementsForPlan uses the plan argument, not live trading plan state', () => {
    const plan: TradingPlanPayload = {
      direction: 'long',
      entry: '60000',
      targets: ['65000'],
      invalidation: '58000',
      timing: '1d',
    };
    service.setTradingPlan({
      direction: 'short',
      entry: '70000',
      targets: ['68000'],
      invalidation: '72000',
      timing: '4h',
    });
    service.setLatest(samplePayload());
    const counts = service.countDrawableElementsForPlan(plan);
    const planOnly = service.countDrawableElementsForPlan({
      direction: 'long',
      entry: '60000',
      targets: ['65000'],
      invalidation: '58000',
      timing: '1d',
    });
    expect(counts).toEqual(planOnly);
    expect(counts.overlays).toBeGreaterThan(0);
  });

  it('excludes peak point lines from trendline overlays', () => {
    service.setLatest({
      patterns: [
        {
          id: 'double_top',
          name: 'Double Top',
          bias: 'bearish',
          lines: [
            {
              label: 'peak_1',
              fromTime: 20,
              fromPrice: 64_000,
              toTime: 20,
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
        },
      ],
    });
    const lines = service.getPatternShapeLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]?.label).toBe('neckline');
  });

  it('markOverlaysApplied uses expected drawable from setLatest payload', async () => {
    service.setLatest(samplePayload());
    service.setLatest({
      patterns: [{ id: 'empty', name: 'Empty', bias: 'neutral' }],
    });
    const pending = service.awaitOverlayPaint(1000);
    const ok = service.markOverlaysApplied({
      sectionId: 'section-1',
      priceLineCount: 0,
      trendlineCount: 0,
    });
    expect(ok).toBe(true);
    await expect(pending).resolves.toEqual({
      ok: true,
      priceLineCount: 0,
      trendlineCount: 0,
    });
  });

  it('requestRepaint bumps repaintRequest signal', () => {
    expect(service.repaintRequest()).toBe(0);
    service.requestRepaint();
    expect(service.repaintRequest()).toBe(1);
  });

  it('markOverlaysApplied resolves awaitOverlayPaint when primitives were painted', async () => {
    service.setLatest(samplePayload());
    const pending = service.awaitOverlayPaint(1000);
    const ok = service.markOverlaysApplied({
      sectionId: 'section-1',
      priceLineCount: 3,
      trendlineCount: 1,
    });
    expect(ok).toBe(true);
    await expect(pending).resolves.toEqual({
      ok: true,
      priceLineCount: 3,
      trendlineCount: 1,
    });
    expect(service.getLastAppliedCounts()).toEqual({
      priceLineCount: 3,
      trendlineCount: 1,
    });
  });

  it('setLatest increments overlayGenerationSignal', () => {
    expect(service.overlayGenerationSignal()).toBe(0);
    service.setLatest(samplePayload());
    expect(service.overlayGenerationSignal()).toBe(1);
    service.setLatest(samplePayload());
    expect(service.overlayGenerationSignal()).toBe(2);
    service.clear();
    expect(service.overlayGenerationSignal()).toBe(0);
  });

  it('markOverlaysApplied rejects awaitOverlayPaint when zero primitives applied', async () => {
    service.setLatest(samplePayload());
    const pending = service.awaitOverlayPaint(1000);
    const ok = service.markOverlaysApplied({
      sectionId: 'section-1',
      priceLineCount: 0,
      trendlineCount: 0,
    });
    expect(ok).toBe(false);
    await expect(pending).resolves.toEqual({
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'zero_primitives_applied',
    });
  });

  it('awaitOverlayPaint times out when chart never paints', async () => {
    vi.useFakeTimers();
    service.setLatest(samplePayload());
    const pending = service.awaitOverlayPaint(200);
    await vi.advanceTimersByTimeAsync(200);
    await expect(pending).resolves.toEqual({
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'paint_timeout',
    });
    vi.useRealTimers();
  });

  it('markOverlaysApplied ACKs when pattern has nothing drawable', async () => {
    service.setLatest({
      patterns: [{ id: 'none', name: 'None', bias: 'neutral' }],
    });
    const pending = service.awaitOverlayPaint(1000);
    const ok = service.markOverlaysApplied({
      sectionId: 'section-1',
      priceLineCount: 0,
      trendlineCount: 0,
    });
    expect(ok).toBe(true);
    await expect(pending).resolves.toEqual({
      ok: true,
      priceLineCount: 0,
      trendlineCount: 0,
    });
  });

  it('markOverlaysSkipped resolves chart_not_ready as retriable failure', async () => {
    service.setLatest(samplePayload());
    const pending = service.awaitOverlayPaint(1000);
    service.markOverlaysSkipped({
      generation: 1,
      reason: 'chart_not_ready',
    });
    await expect(pending).resolves.toEqual({
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'chart_not_ready',
    });
  });

  it('markOverlaysSkipped treats paint_not_needed as success', async () => {
    service.setLatest(samplePayload());
    const pending = service.awaitOverlayPaint(1000);
    service.markOverlaysSkipped({
      generation: 1,
      reason: 'paint_not_needed',
      overlaysPresentOnChart: true,
    });
    await expect(pending).resolves.toEqual({
      ok: true,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'paint_not_needed',
    });
  });

  it('markOverlaysSkipped treats paint_deferred as failure', async () => {
    service.setLatest(samplePayload());
    const pending = service.awaitOverlayPaint(1000);
    service.markOverlaysSkipped({
      generation: 1,
      reason: 'paint_deferred',
      overlaysPresentOnChart: true,
    });
    await expect(pending).resolves.toEqual({
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'paint_deferred',
    });
  });

  it('setLatest abandons prior awaitOverlayPaint with superseded', async () => {
    service.setLatest(samplePayload());
    const pending = service.awaitOverlayPaint(1000);
    service.setLatest(samplePayload());
    await expect(pending).resolves.toEqual({
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason: 'superseded',
    });
  });

  it('skips levels that duplicate shape line prices', () => {
    service.setLatest({
      patterns: [
        {
          id: 'ascending_triangle',
          name: 'Ascending Triangle',
          bias: 'bullish',
          levels: [{ label: 'resistance', price: 100 }],
          lines: [
            {
              label: 'upper',
              fromTime: 0,
              fromPrice: 100,
              toTime: 10,
              toPrice: 100,
            },
          ],
        },
      ],
    });
    const overlays = service.getTradingLevelOverlays();
    expect(overlays).toHaveLength(0);
  });

  it('setTradingPlan increments overlayGenerationSignal and builds plan overlays', () => {
    service.setTradingPlan({
      direction: 'LONG',
      entry: '100',
      targets: ['110'],
      invalidation: '95',
      timing: '1h',
    });
    expect(service.overlayGenerationSignal()).toBe(1);
    expect(service.getTradingLevelOverlays()).toEqual([
      {
        price: 100,
        kind: 'level',
        source: 'plan',
        axisLabel: 'Entry',
        planDirection: 'LONG',
      },
      {
        price: 110,
        kind: 'target',
        source: 'plan',
        axisLabel: 'Target',
        planDirection: 'LONG',
      },
      {
        price: 95,
        kind: 'invalidation',
        source: 'plan',
        axisLabel: 'Invalidation',
        planDirection: 'LONG',
      },
    ]);
  });

  it('setTradingPlan clears an existing pattern reco (one artifact on the chart)', () => {
    service.setLatest(samplePayload());
    expect(service.latestPattern()).not.toBeNull();
    service.setTradingPlan({
      direction: 'LONG',
      entry: '96',
      targets: ['105'],
      invalidation: '88',
      timing: '1h',
    });
    expect(service.latestPattern()).toBeNull();
    expect(service.tradingPlan()).not.toBeNull();
    const overlays = service.getTradingLevelOverlays();
    expect(overlays).toEqual([
      {
        price: 96,
        kind: 'level',
        source: 'plan',
        axisLabel: 'Entry',
        planDirection: 'LONG',
      },
      {
        price: 105,
        kind: 'target',
        source: 'plan',
        axisLabel: 'Target',
        planDirection: 'LONG',
      },
      {
        price: 88,
        kind: 'invalidation',
        source: 'plan',
        axisLabel: 'Invalidation',
        planDirection: 'LONG',
      },
    ]);
    expect(service.getPatternShapeLines()).toHaveLength(0);
  });

  it('setLatest clears an existing trading plan (one artifact on the chart)', () => {
    service.setTradingPlan({
      direction: 'LONG',
      entry: '96',
      targets: ['105'],
      invalidation: '88',
      timing: '1h',
    });
    expect(service.tradingPlan()).not.toBeNull();
    service.setLatest(samplePayload());
    expect(service.tradingPlan()).toBeNull();
    expect(service.latestPattern()).not.toBeNull();
    const overlays = service.getTradingLevelOverlays();
    expect(overlays.every((overlay) => overlay.source === 'reco')).toBe(true);
  });

  it('clear removes trading plan overlays', () => {
    service.setTradingPlan({
      direction: 'LONG',
      entry: '100',
      targets: ['110'],
      invalidation: '95',
      timing: '1h',
    });
    service.clear();
    expect(service.getTradingPlan()).toBeNull();
    expect(service.getTradingLevelOverlays()).toEqual([]);
  });

  it('countDrawableElementsForPayload includes family marker estimate', () => {
    const counts = service.countDrawableElementsForPayload({
      patterns: [
        {
          id: 'head_and_shoulders',
          name: 'Head and Shoulders',
          bias: 'bearish',
          lines: [
            {
              label: 'left_shoulder',
              fromTime: 0,
              fromPrice: 100,
              toTime: 0,
              toPrice: 100,
            },
            {
              label: 'head',
              fromTime: 1,
              fromPrice: 110,
              toTime: 1,
              toPrice: 110,
            },
            {
              label: 'right_shoulder',
              fromTime: 2,
              fromPrice: 101,
              toTime: 2,
              toPrice: 101,
            },
          ],
        },
      ],
    });
    expect(counts.trendlines).toBe(3);
  });
});
