// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';
import type { OhlcCandle } from '../chart/load/chart.service';
import type { TradingPlanPayload } from '../ai/conversation.service';
import type { ChartViewport } from '../types/chart-viewport.types';
import { parseNumericPrice } from '../market/numeric-price.util';
import type { PatternBarViewport } from './pattern-chart-time.util';
import type { PatternOverlayGeometry } from './pattern-overlay-geometry.util';
import {
  buildPlanEntryZone,
  buildPlanLevelOverlays,
} from './trading-plan-price.util';
import type { PatternLine, PatternPayload } from '../ai/llm-chat.service';
import {
  countFamilyPrimitivesFromPattern,
  formatRecoAxisLabel,
  resolvePatternFamily,
} from './pattern-family.util';
import { shouldSkipTwoBoundaryLevel } from './pattern-level-overlay.util';
import { patternExitStructurePrice } from './pattern-exit-point.util';
import { alignOverlayPriceToViewport } from './pattern-overlay-price.util';
const STRUCTURE_PRICE_TOLERANCE_FLOOR = 1e-6;
const STRUCTURE_PRICE_TOLERANCE_FRAC = 1e-4;
const OVERLAY_PRICE_TOLERANCE_FRAC = 1e-6;

export type PriceOverlayKind = 'target' | 'invalidation' | 'level';

export type OverlaySource = 'plan' | 'reco';

export interface PriceOverlay {
  price: number;
  kind: PriceOverlayKind;
  source: OverlaySource;
  axisLabel?: string;
  /** Trading-plan direction (BULLISH/LONG or BEARISH/SHORT) when source is plan. */
  planDirection?: string;
}

export interface PatternTrendlineOverlay {
  fromTime: number;
  fromPrice: number;
  toTime: number;
  toPrice: number;
  label?: string;
}

export interface OverlayPaintResult {
  ok: boolean;
  priceLineCount: number;
  trendlineCount: number;
  reason?: string;
}

export type PaintSkipReason =
  | 'chart_not_ready'
  | 'paint_not_needed'
  | 'paint_deferred'
  | 'generation_cleared'
  | 'overlays_disabled';

import { PATTERN_PAINT_ACK_TIMEOUT_MS } from './pattern-chart-ready.util';

interface OverlayPaintWaiter {
  generation: number;
  resolve: (result: OverlayPaintResult) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

/** Holds latest pattern/plan payloads and overlay paint coordination state. */
@Injectable({
  providedIn: 'root',
})
export class PatternRecognitionService {
  private readonly latest = signal<PatternPayload | null>(null);
  private readonly latestTradingPlan = signal<TradingPlanPayload | null>(null);
  private overlayGeneration = 0;
  private overlaysAppliedGeneration = 0;
  private lastAppliedCounts = { priceLineCount: 0, trendlineCount: 0 };
  private paintWaiter: OverlayPaintWaiter | null = null;
  private chartViewport: ChartViewport | null = null;
  private expectedDrawable: { overlays: number; trendlines: number } | null =
    null;
  private cachedOverlayGeometry: PatternOverlayGeometry | null = null;
  private cachedOverlayGeometryGeneration = 0;
  private geometryResolveContext: {
    viewport: ChartViewport;
    candles: OhlcCandle[];
  } | null = null;

  readonly latestPattern = this.latest.asReadonly();
  readonly tradingPlan = this.latestTradingPlan.asReadonly();
  /** Increments when a new pattern or plan frame is received; used to paint overlays once per turn. */
  readonly overlayGenerationSignal = signal(0);
  /** Bumps when overlays should repaint without a new frame payload. */
  readonly repaintRequest = signal(0);

  /** Sets latest. */
  setLatest(payload: PatternPayload): void {
    this.abandonPaintWaiter('superseded');
    this.latestTradingPlan.set(null);
    this.overlayGeneration += 1;
    this.overlayGenerationSignal.set(this.overlayGeneration);
    this.expectedDrawable = this.countDrawableElementsForPayload(payload);
    this.latest.set(payload);
  }

  /** Sets trading plan. */
  setTradingPlan(plan: TradingPlanPayload | null): void {
    this.abandonPaintWaiter('superseded');
    if (plan) {
      this.latest.set(null);
    }
    this.overlayGeneration += 1;
    this.overlayGenerationSignal.set(this.overlayGeneration);
    this.expectedDrawable = plan
      ? this.countDrawableElementsForPlan(plan)
      : null;
    this.latestTradingPlan.set(plan);
  }

  /** Request repaint. */
  requestRepaint(): void {
    this.repaintRequest.update((value) => value + 1);
  }

  /** Clears . */
  clear(): void {
    this.abandonPaintWaiter('cleared');
    this.latest.set(null);
    this.latestTradingPlan.set(null);
    this.chartViewport = null;
    this.overlayGeneration = 0;
    this.overlayGenerationSignal.set(0);
    this.overlaysAppliedGeneration = 0;
    this.lastAppliedCounts = { priceLineCount: 0, trendlineCount: 0 };
    this.expectedDrawable = null;
    this.repaintRequest.set(0);
    this.cachedOverlayGeometry = null;
    this.cachedOverlayGeometryGeneration = 0;
    this.geometryResolveContext = null;
  }

  /** Pins geometry resolution to the send-time vision snapshot for the turn. */
  setGeometryResolveContext(
    context: { viewport: ChartViewport; candles: OhlcCandle[] } | null,
  ): void {
    this.geometryResolveContext = context;
  }

  /** Returns geometry resolve context. */
  getGeometryResolveContext(): {
    viewport: ChartViewport;
    candles: OhlcCandle[];
  } | null {
    return this.geometryResolveContext;
  }

  /** Stores overlay geometry resolved during live chart paint for the turn. */
  setCachedOverlayGeometry(
    generation: number,
    geometry: PatternOverlayGeometry,
  ): void {
    this.cachedOverlayGeometry = geometry;
    this.cachedOverlayGeometryGeneration = generation;
  }

  /** Returns cached geometry when it matches the current overlay generation. */
  getCachedOverlayGeometry(): PatternOverlayGeometry | null {
    if (this.cachedOverlayGeometryGeneration !== this.overlayGeneration) {
      return null;
    }
    return this.cachedOverlayGeometry;
  }

  /** Whether has drawable overlays. */
  hasDrawableOverlays(): boolean {
    return this.latest() != null || this.latestTradingPlan() != null;
  }

  /** Returns last applied counts. */
  getLastAppliedCounts(): {
    priceLineCount: number;
    trendlineCount: number;
  } {
    return { ...this.lastAppliedCounts };
  }

  /** Drawable overlay/trendline counts for a payload without updating latest state. */
  countDrawableElementsForPayload(payload: PatternPayload): {
    overlays: number;
    trendlines: number;
  } {
    const pattern = payload.patterns?.[0];
    if (!pattern) {
      return { overlays: 0, trendlines: 0 };
    }
    let trendlines = 0;
    if (Array.isArray(pattern.lines)) {
      for (const line of pattern.lines) {
        if (this.lineToTrendlineOverlay(line)) {
          trendlines += 1;
        }
      }
    }
    trendlines += countFamilyPrimitivesFromPattern(pattern);
    return {
      overlays: this.getRecoOverlaysFromPattern(pattern).length,
      trendlines,
    };
  }

  /** Count drawable elements for plan. */
  countDrawableElementsForPlan(plan: TradingPlanPayload): {
    overlays: number;
    trendlines: number;
  } {
    const planOverlays = buildPlanLevelOverlays(plan);
    const pattern = this.latest()?.patterns?.[0];
    if (!pattern) {
      return { overlays: planOverlays.length, trendlines: 0 };
    }
    const trendlines = this.shapeLinesFromPattern(pattern).length;
    const markers = countFamilyPrimitivesFromPattern(pattern);
    const patternOverlays = this.getRecoOverlaysFromPattern(pattern);
    return {
      overlays: planOverlays.length + patternOverlays.length,
      trendlines: trendlines + markers,
    };
  }

  /** Count drawable elements. */
  countDrawableElements(): { overlays: number; trendlines: number } {
    const pattern = this.latest()?.patterns?.[0];
    const markers = pattern ? countFamilyPrimitivesFromPattern(pattern) : 0;
    return {
      overlays: this.getTradingLevelOverlays().length,
      trendlines: this.getPatternShapeLines().length + markers,
    };
  }

  /** Returns plan level overlays. */
  getPlanLevelOverlays(plan: TradingPlanPayload): PriceOverlay[] {
    return buildPlanLevelOverlays(plan).map((overlay) => ({
      ...overlay,
      source: 'plan' as const,
      planDirection: plan.direction,
    }));
  }

  /** Returns reco overlays. */
  getRecoOverlays(): PriceOverlay[] {
    const pattern = this.latest()?.patterns?.[0];
    if (!pattern) {
      return [];
    }
    return this.getRecoOverlaysFromPattern(pattern);
  }

  /** Plan and reco price overlays; both sources included when present. */
  getTradingLevelOverlays(): PriceOverlay[] {
    const plan = this.latestTradingPlan();
    const planOverlays = plan ? this.getPlanLevelOverlays(plan) : [];
    const recoOverlays = this.getRecoOverlays();
    return [...planOverlays, ...recoOverlays];
  }

  /** Entry band for the active trading plan when two entry prices are defined. */
  getPlanEntryZone(): ReturnType<typeof buildPlanEntryZone> {
    const plan = this.latestTradingPlan();
    return plan ? buildPlanEntryZone(plan) : null;
  }

  /** Mark overlays skipped. */
  markOverlaysSkipped(meta: {
    generation: number;
    reason: PaintSkipReason;
    overlaysPresentOnChart?: boolean;
  }): boolean {
    if (meta.generation === 0) {
      return false;
    }
    if (meta.generation !== this.overlayGeneration) {
      return false;
    }
    const drawable = this.expectedDrawable ?? this.countDrawableElements();
    const nothingDrawable = drawable.overlays + drawable.trendlines === 0;
    const alreadyApplied =
      this.overlaysAppliedGeneration === this.overlayGeneration;
    // Success only when this generation truly needs no paint: nothing to draw,
    // or overlays for THIS generation are already on the chart. A deferred paint
    // with stale overlays from a prior generation must not ACK as success.
    const paintNotNeeded =
      meta.reason === 'paint_not_needed' &&
      (alreadyApplied || meta.overlaysPresentOnChart === true);
    if (nothingDrawable || paintNotNeeded) {
      this.overlaysAppliedGeneration = this.overlayGeneration;
      this.completePaintWaiter(
        {
          ok: true,
          priceLineCount: this.lastAppliedCounts.priceLineCount,
          trendlineCount: this.lastAppliedCounts.trendlineCount,
          reason: meta.reason,
        },
        meta.generation,
      );
      return true;
    }
    this.completePaintWaiter(
      {
        ok: false,
        priceLineCount: 0,
        trendlineCount: 0,
        reason: meta.reason,
      },
      meta.generation,
    );
    return true;
  }

  /** Mark overlays applied. */
  markOverlaysApplied(meta: {
    sectionId: string | null;
    priceLineCount: number;
    trendlineCount: number;
  }): boolean {
    if (this.overlayGeneration === 0) {
      return false;
    }
    const drawable = this.expectedDrawable ?? this.countDrawableElements();
    const applied = meta.priceLineCount + meta.trendlineCount;
    const drawableTotal = drawable.overlays + drawable.trendlines;
    this.lastAppliedCounts = {
      priceLineCount: meta.priceLineCount,
      trendlineCount: meta.trendlineCount,
    };
    if (drawableTotal > 0 && applied === 0) {
      this.completePaintWaiter({
        ok: false,
        priceLineCount: meta.priceLineCount,
        trendlineCount: meta.trendlineCount,
        reason: 'zero_primitives_applied',
      });
      return false;
    }
    this.overlaysAppliedGeneration = this.overlayGeneration;
    this.completePaintWaiter({
      ok: true,
      priceLineCount: meta.priceLineCount,
      trendlineCount: meta.trendlineCount,
    });
    return true;
  }

  /** Waits until markOverlaysApplied resolves the current generation or times out. */
  awaitOverlayPaint(
    timeoutMs = PATTERN_PAINT_ACK_TIMEOUT_MS,
  ): Promise<OverlayPaintResult> {
    const generation = this.overlayGeneration;
    if (generation === 0) {
      return Promise.resolve({
        ok: true,
        priceLineCount: 0,
        trendlineCount: 0,
      });
    }
    if (this.overlaysAppliedGeneration >= generation) {
      return Promise.resolve({
        ok: true,
        ...this.lastAppliedCounts,
      });
    }

    return new Promise((resolve) => {
      if (
        this.paintWaiter != null &&
        this.paintWaiter.generation !== generation
      ) {
        this.abandonPaintWaiter('superseded');
      }
      const timeoutId = setTimeout(() => {
        if (this.paintWaiter?.generation !== generation) {
          return;
        }
        this.paintWaiter = null;
        if (this.overlaysAppliedGeneration >= generation) {
          resolve({
            ok: true,
            ...this.lastAppliedCounts,
          });
          return;
        }
        resolve({
          ok: false,
          priceLineCount: 0,
          trendlineCount: 0,
          reason: 'paint_timeout',
        });
      }, timeoutMs);

      this.paintWaiter = { generation, resolve, timeoutId };
    });
  }

  /** Returns latest. */
  getLatest(): PatternPayload | null {
    return this.latest();
  }

  /** Returns trading plan. */
  getTradingPlan(): TradingPlanPayload | null {
    return this.latestTradingPlan();
  }

  /** Sets chart viewport. */
  setChartViewport(viewport: ChartViewport | null): void {
    this.chartViewport = viewport;
  }

  /** Sets viewport from main chart when missing at paint time. */
  ensureChartViewportFallback(viewport: ChartViewport | null): void {
    if (this.chartViewport || !viewport) {
      return;
    }
    this.chartViewport = viewport;
  }

  /** Returns chart viewport. */
  getChartViewport(): ChartViewport | null {
    return this.chartViewport;
  }

  /** Converts to bar viewport. */
  toBarViewport(): PatternBarViewport | undefined {
    if (!this.chartViewport) {
      return undefined;
    }
    return {
      barOffset: this.chartViewport.bar_offset,
      barCount: this.chartViewport.bar_count,
      lastCandleIndex: this.chartViewport.last_candle_index,
    };
  }

  /** Pattern shape trendlines from `patterns[0].lines`. */
  getPatternShapeLines(): PatternTrendlineOverlay[] {
    return this.getTrendlineOverlays();
  }

  /** Trendline segments from `patterns[0].lines`. */
  getTrendlineOverlays(): PatternTrendlineOverlay[] {
    const latest = this.latest();
    if (!latest) return [];
    const pattern = latest.patterns?.[0];
    if (!pattern?.lines?.length) return [];
    const out: PatternTrendlineOverlay[] = [];
    for (const line of pattern.lines) {
      const segment = this.lineToTrendlineOverlay(line);
      if (segment) out.push(segment);
    }
    return out;
  }

  private getRecoOverlaysFromPattern(
    pattern: NonNullable<PatternPayload['patterns']>[number],
  ): PriceOverlay[] {
    const shapeLines = this.shapeLinesFromPattern(pattern);
    const overlays: PriceOverlay[] = [];
    if (Array.isArray(pattern.targets)) {
      const targets = pattern.targets;
      targets.forEach((target, index) => {
        const price = alignOverlayPriceToViewport(
          this.coercePrice(target),
          this.chartViewport,
        );
        if (price != null) {
          overlays.push({
            price,
            kind: 'target',
            source: 'reco',
            axisLabel: formatRecoAxisLabel('target', {
              targetIndex: index,
              targetCount: targets.length,
            }),
          });
        }
      });
    }
    const invalidation = alignOverlayPriceToViewport(
      this.coercePrice(pattern.invalidation),
      this.chartViewport,
    );
    if (invalidation != null && invalidation !== 0) {
      overlays.push({
        price: invalidation,
        kind: 'invalidation',
        source: 'reco',
        axisLabel: formatRecoAxisLabel('invalidation'),
      });
    }
    if (Array.isArray(pattern.levels)) {
      for (const level of pattern.levels) {
        if (shouldSkipTwoBoundaryLevel(level.label, pattern)) {
          continue;
        }
        const price = alignOverlayPriceToViewport(
          this.coercePrice(level.price),
          this.chartViewport,
        );
        if (price == null || this.levelDuplicatesShape(price, shapeLines)) {
          continue;
        }
        overlays.push({
          price,
          kind: 'level',
          source: 'reco',
          axisLabel: formatRecoAxisLabel('level', {
            levelLabel: level.label?.trim() || undefined,
          }),
        });
      }
    }
    this.ensureReversalStructureOverlay(pattern, overlays);
    return overlays;
  }

  /** Adds the structure level for horizontal_reversal when shape lines suppress it. */
  private ensureReversalStructureOverlay(
    pattern: NonNullable<PatternPayload['patterns']>[number],
    overlays: PriceOverlay[],
  ): void {
    if (resolvePatternFamily(pattern.id ?? '') !== 'horizontal_reversal') {
      return;
    }
    const structurePrice = alignOverlayPriceToViewport(
      patternExitStructurePrice(pattern),
      this.chartViewport,
    );
    if (structurePrice == null) {
      return;
    }
    const tolerance = Math.max(
      STRUCTURE_PRICE_TOLERANCE_FLOOR,
      Math.abs(structurePrice) * STRUCTURE_PRICE_TOLERANCE_FRAC,
    );
    const alreadyPresent = overlays.some(
      (overlay) => Math.abs(overlay.price - structurePrice) <= tolerance,
    );
    if (alreadyPresent) {
      return;
    }
    const id = (pattern.id ?? '').toLowerCase();
    const matchedLabel = pattern.levels?.find((level) => {
      const price = alignOverlayPriceToViewport(
        this.coercePrice(level.price),
        this.chartViewport,
      );
      return price != null && Math.abs(price - structurePrice) <= tolerance;
    })?.label;
    overlays.push({
      price: structurePrice,
      kind: 'level',
      source: 'reco',
      axisLabel: formatRecoAxisLabel('level', {
        levelLabel:
          matchedLabel?.trim() || (id.includes('top') ? 'neckline' : 'support'),
      }),
    });
  }

  private shapeLinesFromPattern(
    pattern: NonNullable<PatternPayload['patterns']>[number],
  ): PatternTrendlineOverlay[] {
    if (!pattern.lines?.length) return [];
    const out: PatternTrendlineOverlay[] = [];
    for (const line of pattern.lines) {
      const segment = this.lineToTrendlineOverlay(line);
      if (segment) out.push(segment);
    }
    return out;
  }

  private levelDuplicatesShape(
    price: number,
    shapeLines: PatternTrendlineOverlay[],
  ): boolean {
    const tolerance = Math.max(
      OVERLAY_PRICE_TOLERANCE_FRAC,
      Math.abs(price) * OVERLAY_PRICE_TOLERANCE_FRAC,
    );
    for (const line of shapeLines) {
      if (
        Math.abs(line.fromPrice - price) <= tolerance ||
        Math.abs(line.toPrice - price) <= tolerance
      ) {
        return true;
      }
      if (
        Math.abs(line.fromPrice - line.toPrice) <= tolerance &&
        Math.abs(line.fromPrice - price) <= tolerance
      ) {
        return true;
      }
    }
    return false;
  }

  private completePaintWaiter(
    result: OverlayPaintResult,
    generation = this.overlayGeneration,
  ): void {
    const waiter = this.paintWaiter;
    if (!waiter || waiter.generation !== generation) {
      return;
    }
    clearTimeout(waiter.timeoutId);
    waiter.resolve(result);
    this.paintWaiter = null;
  }

  private abandonPaintWaiter(reason: string): void {
    const waiter = this.paintWaiter;
    if (!waiter) {
      return;
    }
    clearTimeout(waiter.timeoutId);
    waiter.resolve({
      ok: false,
      priceLineCount: 0,
      trendlineCount: 0,
      reason,
    });
    this.paintWaiter = null;
  }

  private lineToTrendlineOverlay(
    line: PatternLine,
  ): PatternTrendlineOverlay | null {
    const fromTime = this.coercePrice(
      line.fromTime ?? (line as { from_time?: unknown }).from_time,
    );
    const fromPrice = this.coercePrice(
      line.fromPrice ?? (line as { from_price?: unknown }).from_price,
    );
    const toTime = this.coercePrice(
      line.toTime ?? (line as { to_time?: unknown }).to_time,
    );
    const toPrice = this.coercePrice(
      line.toPrice ?? (line as { to_price?: unknown }).to_price,
    );
    if (
      fromTime == null ||
      fromPrice == null ||
      toTime == null ||
      toPrice == null
    ) {
      return null;
    }
    if (fromTime === toTime) {
      return null;
    }
    return {
      fromTime,
      fromPrice,
      toTime,
      toPrice,
      label: line.label,
    };
  }

  private coercePrice(value: unknown): number | null {
    return parseNumericPrice(value);
  }
}
