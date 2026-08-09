// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  input,
  effect,
  viewChild,
  ElementRef,
  OnDestroy,
  ChangeDetectionStrategy,
  inject,
  ChangeDetectorRef,
  signal,
  computed,
  untracked,
} from '@angular/core';
import type { OhlcCandle } from '../../core/chart/load/chart.service';
import { ChartScaleActionsService } from '../../core/chart/scale/chart-scale-actions.service';
import { attachContextMenuCloseListeners } from '../../core/shell/context-menu-close.util';
import { SectionScreenshotCaptureService } from '../../core/shell/section-screenshot-capture.service';
import { handleChartContextMenuSnapshot } from '../../core/chart/scale/chart-context-menu-snapshot.util';
import {
  DEFAULT_PRICE_CANDLE_MODE,
  PriceCandleMode,
} from '../../core/types/center-chart.types';
import { PriceCandleModeService } from '../../core/chart/price/price-candle-mode.service';
import { CssVarsDirective } from '../../core/directives/css-vars.directive';
import { ChartShellComponent } from '../chart-shell/chart-shell.component';
import { PriceChartService } from '../../core/chart/price';
import {
  chartContainerHasLayout,
  runWhenChartContainerReady,
  type ChartContainerReadyHandle,
} from '../../core/chart/load/chart-container-ready.util';
import {
  PatternRecognitionService,
  type PriceOverlay,
} from '../../core/pattern/pattern-recognition.service';
import { PatternRecoChartShellService } from '../../core/pattern/pattern-reco-chart-shell.service';
import { PatternRecoCrossWindowService } from '../../core/pattern/pattern-reco-cross-window.service';
import { PatternOverlayPaintDriver } from '../../core/pattern/pattern-overlay-paint-driver.service';
import { resolvePatternOverlayGeometry } from '../../core/pattern/pattern-overlay-geometry.util';
import { collectPatternLevelPrices } from '../../core/pattern/pattern-level-overlay.util';
import {
  deriveFamilyPrimitives,
  resolvePatternFamily,
} from '../../core/pattern/pattern-family.util';
import {
  exitPointMarkerAllowed,
  filterLivePatternMarkers,
} from '../../core/pattern/pattern-live-marker.util';
import { formatPatternBadgeDisplay } from '../../core/pattern/pattern-screenshot-badge.util';
import {
  shouldClearPatternOverlays,
  shouldPaintPatternOverlays,
} from '../../core/pattern/pattern-chart-overlay.util';
import { openTimeMsToUtcTimestamp } from '../../core/chart/sync/chart-time.util';
import type { UTCTimestamp } from 'lightweight-charts';

/** PriceChartComponent — public API. */
@Component({
  selector: 'app-price-chart',
  standalone: true,
  imports: [ChartShellComponent, CssVarsDirective],
  providers: [PriceChartService],
  templateUrl: './price-chart.component.html',
  styleUrl: './price-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PriceChartComponent implements OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly chartScaleActions = inject(ChartScaleActionsService);
  private readonly sectionScreenshotCapture = inject(
    SectionScreenshotCaptureService,
  );
  private readonly priceChartService = inject(PriceChartService);
  private readonly priceCandleModeService = inject(PriceCandleModeService);
  private readonly containerRef =
    viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  private readonly chartShellRef = viewChild(ChartShellComponent);

  readonly contextMenuOpen = signal(false);
  readonly contextMenuPosition = signal({ x: 0, y: 0 });
  readonly priceScaleLocked = signal(false);

  readonly symbol = input.required<string>();
  readonly exchangeId = input.required<number>();
  readonly candles = input<OhlcCandle[]>([]);
  readonly interval = input<string>('');
  readonly lastPrice = input<number | null | undefined>(null);
  readonly bidPrice = input<number | null | undefined>(null);
  readonly askPrice = input<number | null | undefined>(null);
  readonly loading = input<boolean>(false);
  readonly error = input<boolean>(false);
  readonly candleMode = input<PriceCandleMode>(DEFAULT_PRICE_CANDLE_MODE);
  /** When true, candle mode is read from PriceCandleModeService for sectionId. */
  readonly useStoredCandleMode = input<boolean>(false);
  readonly showMa = input<boolean>(false);
  readonly sectionId = input<string | null>(null);
  readonly autoFitOnInit = input<boolean>(false);
  readonly showTimeAxis = input<boolean>(true);
  readonly enablePatternOverlays = input<boolean>(false);

  private contextMenuCloseListeners: (() => void) | null = null;
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly patternRecoCrossWindow = inject(
    PatternRecoCrossWindowService,
  );
  private readonly patternRecoChartShell = inject(PatternRecoChartShellService);
  private readonly patternOverlayPaintDriver = inject(
    PatternOverlayPaintDriver,
  );
  private lastPaintedOverlayGeneration = 0;
  private lastPaintedChartShellGeneration = 0;
  private lastPaintedRepaintRequest = 0;
  private overlayPaintFrameId: number | null = null;

  protected readonly patternBadge = computed(() => {
    if (
      !this.enablePatternOverlays() ||
      this.loading() ||
      this.candles().length === 0
    ) {
      return null;
    }
    const pattern = this.patternRecognition.latestPattern()?.patterns?.[0];
    if (!pattern) {
      return null;
    }
    return formatPatternBadgeDisplay(pattern.name, pattern.bias);
  });

  /** True when LWC shell, layout, and candles are ready for pattern overlay paint. */
  protected readonly overlayChartReady = computed(() => {
    // Recompute when the chart is (re)built or candle data is applied so the
    // non-reactive hasActiveChart() read below is never stale.
    this.priceChartService.chartShellGeneration();
    this.priceChartService.seriesDataRevision();
    if (this.candles().length === 0) {
      return false;
    }
    const container = this.containerRef()?.nativeElement;
    if (container == null || !chartContainerHasLayout(container)) {
      return false;
    }
    return this.priceChartService.hasActiveChart();
  });

  /** Constructs the instance. */
  constructor() {
    effect((onCleanup) => {
      const candles = this.candles();
      const symbol = this.symbol();
      const exchangeId = this.exchangeId();
      if (this.loading()) {
        this.priceChartService.retainWhileLoading(
          this.sectionId(),
          symbol,
          exchangeId,
        );
        return;
      }
      const candleMode = this.resolveCandleMode();
      const showMa = this.showMa();
      this.interval();
      this.sectionId();
      this.autoFitOnInit();
      this.showTimeAxis();
      if (candles.length === 0) return;

      const handle = this.scheduleChartUpdate((container) => {
        this.priceChartService.update(container, {
          symbol,
          exchangeId,
          interval: this.interval(),
          candles,
          lastPrice: null,
          bidPrice: null,
          askPrice: null,
          loading: this.loading(),
          candleMode,
          showMa,
          sectionId: this.sectionId(),
          autoFitOnInit: this.autoFitOnInit(),
          showTimeAxis: this.showTimeAxis(),
          useStoredCandleMode: this.useStoredCandleMode(),
        });
        this.priceScaleLocked.set(this.priceChartService.getPriceScaleLocked());
      });
      onCleanup(() => handle.abort());
    });

    effect((onCleanup) => {
      if (!this.enablePatternOverlays()) {
        this.patternRecoChartShell.setShellReady(false);
        return;
      }
      this.patternOverlayPaintDriver.registerFlushPaint(() => {
        this.flushPatternOverlayPaint();
      });
      this.patternRecognition.overlayGenerationSignal();
      this.patternRecognition.repaintRequest();
      this.priceChartService.chartShellGeneration();
      const ready = this.overlayChartReady();
      this.patternRecoChartShell.setShellReady(ready);
      untracked(() => this.schedulePatternOverlayPaint());
      onCleanup(() => {
        this.cancelScheduledOverlayPaint();
        this.patternOverlayPaintDriver.unregisterFlushPaint();
      });
    });

    effect(() => {
      if (this.loading()) return;
      const candles = this.candles();
      if (candles.length === 0) return;
      const lastPrice = this.lastPrice();
      const bidPrice = this.bidPrice();
      const askPrice = this.askPrice();

      this.priceChartService.updateQuotes({
        candles,
        lastPrice,
        bidPrice,
        askPrice,
      });
    });
  }

  /** Lifecycle: ngOnDestroy. */
  ngOnDestroy(): void {
    this.cancelScheduledOverlayPaint();
    this.patternOverlayPaintDriver.unregisterFlushPaint();
    this.patternRecoChartShell.setShellReady(false);
    this.priceChartService.destroy(this.sectionId());
  }

  private resolveCandleMode(): PriceCandleMode {
    const sectionId = this.sectionId();
    if (this.useStoredCandleMode() && sectionId) {
      return (
        this.priceCandleModeService.modes()[sectionId] ??
        DEFAULT_PRICE_CANDLE_MODE
      );
    }
    return this.candleMode();
  }

  private scheduleChartUpdate(
    run: (container: HTMLElement) => void,
  ): ChartContainerReadyHandle {
    return runWhenChartContainerReady(
      () => this.containerRef()?.nativeElement,
      run,
    );
  }

  /** Runs overlay paint immediately, bypassing rAF coalescing. */
  private flushPatternOverlayPaint(): void {
    this.cancelScheduledOverlayPaint();
    this.paintPatternOverlaysIfNeeded();
  }

  /** Coalesces overlay paint to one animation frame per burst. */
  private schedulePatternOverlayPaint(): void {
    if (this.overlayPaintFrameId != null) {
      return;
    }
    this.overlayPaintFrameId = requestAnimationFrame(() => {
      this.overlayPaintFrameId = null;
      this.paintPatternOverlaysIfNeeded();
    });
  }

  private cancelScheduledOverlayPaint(): void {
    if (this.overlayPaintFrameId != null) {
      cancelAnimationFrame(this.overlayPaintFrameId);
      this.overlayPaintFrameId = null;
    }
  }

  /**
   * Paints pattern overlays when a new reco/plan arrives, chart is rebuilt,
   * repaint is requested, or overlays were lost. Ticker updates do not repaint.
   */
  private paintPatternOverlaysIfNeeded(): void {
    if (!this.enablePatternOverlays()) {
      return;
    }
    const generation = this.patternRecognition.overlayGenerationSignal();
    const chartShell = this.priceChartService.chartShellGeneration();
    const repaintRequest = this.patternRecognition.repaintRequest();

    if (shouldClearPatternOverlays(true, generation)) {
      this.lastPaintedOverlayGeneration = 0;
      this.lastPaintedChartShellGeneration = 0;
      this.lastPaintedRepaintRequest = 0;
      this.priceChartService.clearPatternOverlays();
      return;
    }

    const chartReady = this.overlayChartReady();

    if (
      !shouldPaintPatternOverlays({
        enabled: true,
        overlayGeneration: generation,
        chartShellGeneration: chartShell,
        repaintRequest,
        lastPaintedGeneration: this.lastPaintedOverlayGeneration,
        lastPaintedChartShell: this.lastPaintedChartShellGeneration,
        lastPaintedRepaintRequest: this.lastPaintedRepaintRequest,
        hasDrawableOverlays: this.patternRecognition.hasDrawableOverlays(),
        chartReady,
      })
    ) {
      const overlaysPresent =
        this.priceChartService.hasPatternOverlaysPainted();
      if (!chartReady) {
        this.patternRecognition.markOverlaysSkipped({
          generation,
          reason: 'chart_not_ready',
        });
      } else if (!this.patternRecognition.hasDrawableOverlays()) {
        this.patternRecognition.markOverlaysSkipped({
          generation,
          reason: 'paint_not_needed',
          overlaysPresentOnChart: overlaysPresent,
        });
      } else if (
        generation === this.lastPaintedOverlayGeneration &&
        overlaysPresent
      ) {
        this.patternRecognition.markOverlaysSkipped({
          generation,
          reason: 'paint_not_needed',
          overlaysPresentOnChart: true,
        });
      } else {
        this.patternRecognition.markOverlaysSkipped({
          generation,
          reason: 'paint_deferred',
          overlaysPresentOnChart: overlaysPresent,
        });
      }
      return;
    }

    this.applyPatternOverlaysToChart(this.candles());
    this.lastPaintedOverlayGeneration = generation;
    this.lastPaintedChartShellGeneration = chartShell;
    this.lastPaintedRepaintRequest = repaintRequest;
  }

  private applyPatternOverlaysToChart(candles: OhlcCandle[]): void {
    if (!this.patternRecognition.getChartViewport()) {
      this.patternRecognition.ensureChartViewportFallback(
        this.patternRecoCrossWindow.resolveChartViewportLocally(),
      );
    }
    const pattern = this.patternRecognition.getLatest()?.patterns?.[0];
    const geometryCtx = this.patternRecognition.getGeometryResolveContext();
    const viewportMeta =
      geometryCtx?.viewport ?? this.patternRecognition.getChartViewport();
    const barViewport = viewportMeta
      ? {
          barOffset: viewportMeta.bar_offset ?? 0,
          barCount: viewportMeta.bar_count,
          lastCandleIndex: viewportMeta.last_candle_index,
        }
      : this.patternRecognition.toBarViewport();
    const candlesForGeometry = geometryCtx?.candles ?? candles;
    const rawTrendlines = this.patternRecognition.getPatternShapeLines();
    const overlayGeometry =
      pattern != null && barViewport != null
        ? resolvePatternOverlayGeometry({
            pattern,
            rawTrendlines,
            candles: candlesForGeometry,
            viewport: barViewport,
            priceLow: viewportMeta?.price_low,
            priceHigh: viewportMeta?.price_high,
          })
        : null;
    if (overlayGeometry != null) {
      this.patternRecognition.setCachedOverlayGeometry(
        this.patternRecognition.overlayGenerationSignal(),
        overlayGeometry,
      );
    }
    const patternSpan =
      pattern?.start_time != null && pattern?.end_time != null
        ? { startTime: pattern.start_time, endTime: pattern.end_time }
        : undefined;
    const levelPrices = pattern ? collectPatternLevelPrices(pattern) : [];
    const exitPoint = overlayGeometry?.exitPoint ?? null;
    const trendlinesToPaint = overlayGeometry?.paintableTrendlines ?? [];
    const snappedTrendlines = overlayGeometry?.snappedTrendlines ?? [];
    const paintViewport =
      barViewport ?? this.patternRecognition.toBarViewport();
    const rawMarkers = pattern
      ? deriveFamilyPrimitives(
          pattern,
          resolvePatternFamily(pattern.id),
          candles,
          paintViewport,
          snappedTrendlines,
        )
      : [];
    const markers = filterLivePatternMarkers(rawMarkers, levelPrices);
    const exitCandle =
      exitPoint != null &&
      exitPoint.barIndex >= 0 &&
      exitPoint.barIndex < candlesForGeometry.length
        ? candlesForGeometry[exitPoint.barIndex]
        : null;
    const exitPointPaint =
      exitPoint != null &&
      exitCandle != null &&
      exitPointMarkerAllowed(exitPoint.barIndex, markers)
        ? {
            time: openTimeMsToUtcTimestamp(
              exitCandle.open_time,
            ) as UTCTimestamp,
            price: exitPoint.price,
          }
        : null;
    const overlays: PriceOverlay[] =
      this.patternRecognition.getTradingLevelOverlays();
    this.priceChartService.applyPlanEntryZone(
      this.patternRecognition.getPlanEntryZone(),
    );
    const priceLineCount = this.priceChartService.applyPriceOverlays(overlays);
    const paintOptions = {
      patternSpan,
      viewport: paintViewport,
      bias: pattern?.bias,
      exitPoint: exitPointPaint,
    };
    let trendlineCount;
    let markerCount;
    try {
      trendlineCount = this.priceChartService.applyPatternTrendlines(
        trendlinesToPaint,
        candles,
        paintOptions,
      );
      markerCount = pattern
        ? this.priceChartService.applyPatternMarkers(
            markers,
            candles,
            paintOptions,
          )
        : 0;
    } catch (error) {
      console.error('[pattern-reco] overlay paint failed', error);
      this.patternRecognition.markOverlaysApplied({
        sectionId: this.sectionId(),
        priceLineCount,
        trendlineCount: 0,
      });
      return;
    }
    this.patternRecognition.markOverlaysApplied({
      sectionId: this.sectionId(),
      priceLineCount,
      trendlineCount: trendlineCount + markerCount,
    });
  }

  protected onContextMenu(event: MouseEvent): void {
    const container = this.containerRef()?.nativeElement;
    if (!container) return;
    const pos = this.chartScaleActions.getContextMenuPosition(event, container);
    if (!pos) return;
    event.preventDefault();
    this.contextMenuPosition.set(pos);
    this.contextMenuOpen.set(true);
    this.cdr.markForCheck();
    this.contextMenuCloseListeners = this.attachContextMenuCloseListeners();
    setTimeout(() => this.chartShellRef()?.focusFirstItem(), 0);
  }

  private attachContextMenuCloseListeners(): () => void {
    return attachContextMenuCloseListeners(
      () => this.chartShellRef()?.getContextMenuElement() ?? undefined,
      () => this.closeContextMenu(),
    );
  }

  private closeContextMenu(): void {
    if (this.contextMenuCloseListeners) {
      this.contextMenuCloseListeners();
      this.contextMenuCloseListeners = null;
    }
    this.contextMenuOpen.set(false);
    this.cdr.markForCheck();
  }

  protected onResetPriceScale(): void {
    const adapter = this.priceChartService.getChartScaleAdapter();
    if (
      !adapter.getMainSeries() ||
      !this.symbol() ||
      this.candles().length === 0
    ) {
      this.closeContextMenu();
      return;
    }
    this.priceChartService.onResetPriceScale();
    this.closeContextMenu();
  }

  protected onAutoFitPriceScale(): void {
    const adapter = this.priceChartService.getChartScaleAdapter();
    if (
      !adapter.getChart() ||
      !adapter.getMainSeries() ||
      this.candles().length === 0
    ) {
      this.closeContextMenu();
      return;
    }
    this.priceChartService.onAutoFitPriceScale(this.candles());
    this.closeContextMenu();
  }

  protected onToggleLockPriceBarRatio(): void {
    this.priceChartService.onToggleLockPriceBarRatio();
    this.priceScaleLocked.set(this.priceChartService.getPriceScaleLocked());
    this.closeContextMenu();
  }
  protected onSnapshot(): void {
    void handleChartContextMenuSnapshot(
      this.sectionId(),
      () => this.closeContextMenu(),
      this.sectionScreenshotCapture,
    );
  }
}
