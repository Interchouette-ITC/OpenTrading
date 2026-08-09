// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  input,
  inject,
  viewChild,
  ElementRef,
  HostListener,
  ChangeDetectionStrategy,
  computed,
  effect,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CssVarsDirective } from '../../core/directives/css-vars.directive';
import { CenterSectionsLayoutService } from '../../core/shell/center-sections-layout.service';
import { ChartIntervalService } from '../../core/chart/load/chart-interval.service';
import { ChartIntervalCapabilitiesService } from '../../core/chart/load/chart-interval-capabilities.service';
import { DEFAULT_CHART_INTERVAL } from '../../core/constants/chart.constants';
import { CHART_Y_AXIS_ZONE_PX } from '../../core/constants/chart.constants';
import { type DetailSelection } from '../../core/market/detail.service';
import { WatchlistService } from '../../core/market/watchlist.service';
import {
  CENTER_CHART_TYPES,
  CENTER_CHART_TYPE_LABELS,
  DEFAULT_PRICE_CANDLE_MODE,
  PATTERN_RECO_CANDLE_MODE,
  PRICE_MA_CANDLE_MODE,
  PriceCandleMode,
  type CenterChartType,
} from '../../core/types/center-chart.types';
import {
  ChartPriceScalePersistenceService,
  type ChartPriceScaleKey,
} from '../../core/chart/scale/chart-price-scale-persistence.service';
import { PriceChartComponent } from '../price-chart/price-chart.component';
import { VolumeChartComponent } from '../volume-chart/volume-chart.component';
import { MacdChartComponent } from '../macd-chart/macd-chart.component';
import { RsiChartComponent } from '../rsi-chart/rsi-chart.component';
import { MfiChartComponent } from '../mfi-chart/mfi-chart.component';
import { StochRsiChartComponent } from '../stoch-rsi-chart/stoch-rsi-chart.component';
import { CipherBChartComponent } from '../cipher-b-chart/cipher-b-chart.component';
import { BollingerChartComponent } from '../bollinger-chart/bollinger-chart.component';
import { AtrChartComponent } from '../atr-chart/atr-chart.component';
import { AdxChartComponent } from '../adx-chart/adx-chart.component';
import { BreakoutChartComponent } from '../breakout-chart/breakout-chart.component';
import { CmfChartComponent } from '../cmf-chart/cmf-chart.component';
import { CumulativeVolumeChartComponent } from '../cumulative-volume-chart/cumulative-volume-chart.component';
import { VwapChartComponent } from '../vwap-chart/vwap-chart.component';
import { EomChartComponent } from '../eom-chart/eom-chart.component';
import { NviPviChartComponent } from '../nvi-pvi-chart/nvi-pvi-chart.component';
import { SectionChartLegendComponent } from '../section-chart-legend/section-chart-legend.component';
import { PriceCandleModeToolbarComponent } from '../price-candle-mode-toolbar/price-candle-mode-toolbar.component';
import { PriceCandleModeService } from '../../core/chart/price/price-candle-mode.service';
import {
  CenterOhlcLoadService,
  parseOhlcLoadKey,
  type CenterChartData,
} from '../../core/chart/load/center-ohlc-load.service';
import { ChartTimeScaleSyncService } from '../../core/chart/sync/chart-time-scale-sync.service';
import { ChartLoadDiagnosticsService } from '../../core/chart/load/chart-load-diagnostics.service';
import { PatternRecognitionService } from '../../core/pattern/pattern-recognition.service';
import { PatternRichExportService } from '../../core/pattern/pattern-rich-export.service';
import { priceChartSyncId } from '../../core/chart/sync/chart-sync-id.util';

export type { CenterChartData };

/** CenterSectionsComponent — public API. */
@Component({
  selector: 'app-center-sections',
  standalone: true,
  imports: [
    FormsModule,
    PriceChartComponent,
    VolumeChartComponent,
    MacdChartComponent,
    RsiChartComponent,
    MfiChartComponent,
    StochRsiChartComponent,
    CipherBChartComponent,
    BollingerChartComponent,
    AtrChartComponent,
    AdxChartComponent,
    BreakoutChartComponent,
    CmfChartComponent,
    CumulativeVolumeChartComponent,
    VwapChartComponent,
    EomChartComponent,
    NviPviChartComponent,
    SectionChartLegendComponent,
    PriceCandleModeToolbarComponent,
    CssVarsDirective,
  ],
  templateUrl: './center-sections.component.html',
  styleUrl: './center-sections.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CenterSectionsComponent {
  readonly layoutService = inject(CenterSectionsLayoutService);
  protected readonly priceCandleModeService = inject(PriceCandleModeService);
  protected readonly PriceCandleMode = PriceCandleMode;
  protected readonly priceMaCandleMode = PRICE_MA_CANDLE_MODE;
  protected readonly patternRecoCandleMode = PATTERN_RECO_CANDLE_MODE;
  private readonly ohlcLoad = inject(CenterOhlcLoadService);
  private readonly watchlistService = inject(WatchlistService);
  private readonly chartInterval = inject(ChartIntervalService);
  private readonly intervalCapabilities = inject(
    ChartIntervalCapabilitiesService,
  );
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly patternRichExport = inject(PatternRichExportService);
  private readonly priceScalePersistence = inject(
    ChartPriceScalePersistenceService,
  );
  private readonly timeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly loadDiagnostics = inject(ChartLoadDiagnosticsService);
  /** Passed from main-layout so charts update when a symbol is selected. */
  readonly selection = input<DetailSelection | null>(null);

  /** Current API interval (e.g. 1m, 1d, 3M) for passing to indicators that scale by timeframe. */
  protected readonly currentApiInterval = this.chartInterval.apiInterval;

  /** Stable OHLC load key; effect runs only when this string changes. */
  protected readonly ohlcLoadKey = computed((): string | null => {
    const sel = this.selection();
    if (!sel) return null;
    let interval = this.chartInterval.apiInterval();
    if (
      !this.intervalCapabilities.isApiIntervalSupported(
        sel.exchangeId,
        interval,
      )
    ) {
      interval = DEFAULT_CHART_INTERVAL;
    }
    return `${sel.symbol}:${sel.exchangeId}:${sel.marketType}:${interval}`;
  });

  protected readonly chartData = this.ohlcLoad.data;

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      const sel = this.selection();
      const items = this.watchlistService.currentListItems();
      if (!sel) return;
      const item = items.find(
        (i) => i.symbol === sel.symbol && i.exchange_id === sel.exchangeId,
      );
      if (!item) return;
      this.ohlcLoad.data.update((prev) => ({
        ...prev,
        bidPrice:
          item.bidPrice != null && Number.isFinite(item.bidPrice)
            ? item.bidPrice
            : (prev.bidPrice ?? null),
        askPrice:
          item.askPrice != null && Number.isFinite(item.askPrice)
            ? item.askPrice
            : (prev.askPrice ?? null),
        lastPrice:
          item.price != null && Number.isFinite(item.price)
            ? item.price
            : (prev.lastPrice ?? null),
      }));
    });

    effect((onCleanup) => {
      const loadKey = this.ohlcLoadKey();
      if (!loadKey) {
        this.ohlcLoad.clear();
        return;
      }

      const bind = this.ohlcLoad.bind(parseOhlcLoadKey(loadKey));
      if (!bind.rebound) {
        this.patternRecognition.clear();
        this.patternRichExport.clearAllVisionBases();
      }

      onCleanup(() => {
        this.ohlcLoad.scheduleRelease(bind.loadKey, bind.generation);
      });
    });

    effect((onCleanup) => {
      const container = this.containerRef()?.nativeElement;
      const crosshair = this.crosshairRef()?.nativeElement;
      if (!container || !crosshair) {
        return;
      }
      this.timeScaleSync.bindStackCrosshair(
        () => this.containerRef()?.nativeElement ?? null,
        () => this.crosshairRef()?.nativeElement ?? null,
        () => this.resolveReferencePricePaneId(),
        () => this.resizeTopId !== null || this.resizeBottomId !== null,
      );
      onCleanup(() => {
        this.timeScaleSync.detachStackCrosshair();
      });
    });

    effect(() => {
      const x = this.stackCrosshairX();
      if (x === null) {
        return;
      }
      const container = this.containerRef()?.nativeElement;
      if (!container) {
        return;
      }
      const rect = container.getBoundingClientRect();
      this.maybeProbeTailAlignment(x, rect.width - CHART_Y_AXIS_ZONE_PX);
    });
  }

  protected readonly containerRef =
    viewChild<ElementRef<HTMLDivElement>>('containerRef');
  protected readonly crosshairRef =
    viewChild<ElementRef<HTMLDivElement>>('crosshairRef');
  protected readonly chartTypes = CENTER_CHART_TYPES;

  /** Chart types available for a section dropdown (at most one Pattern reco). */
  protected chartTypesForSection(
    sectionId: string,
  ): readonly CenterChartType[] {
    const patternRecoId = this.layoutService.patternRecoSectionId();
    if (patternRecoId === null || patternRecoId === sectionId) {
      return this.chartTypes;
    }
    return this.chartTypes.filter((t) => t !== 'patternReco');
  }
  /** Native LW crosshair X mapped into the stack container (px). */
  protected readonly stackCrosshairX = this.timeScaleSync.stackCrosshairX;

  private resizeTopId: string | null = null;
  private resizeBottomId: string | null = null;
  private lastClientY = 0;
  private moveListener: ((e: MouseEvent) => void) | null = null;
  private upListener: (() => void) | null = null;

  protected chartTypeLabel(type: CenterChartType): string {
    return CENTER_CHART_TYPE_LABELS[type];
  }

  protected priceCandleMode(sectionId: string): PriceCandleMode {
    return (
      this.priceCandleModeService.modes()[sectionId] ??
      DEFAULT_PRICE_CANDLE_MODE
    );
  }

  protected onPriceCandleModeChange(
    sectionId: string,
    mode: PriceCandleMode,
  ): void {
    this.priceCandleModeService.setMode(sectionId, mode);
  }

  private isCenterChartType(value: string): value is CenterChartType {
    return this.chartTypes.includes(value as CenterChartType);
  }

  private getPriceScaleKeyForChartType(
    type: CenterChartType,
  ): ChartPriceScaleKey | null {
    if (type === 'none') return null;
    if (type === 'price' || type === 'priceMa' || type === 'patternReco') {
      return 'price';
    }
    return type;
  }

  protected onChartTypeChange(sectionId: string, value: string): void {
    if (!this.isCenterChartType(value)) return;
    const type = value;
    const key = this.getPriceScaleKeyForChartType(type);
    const sel = this.selection();
    if (key && sel) {
      const interval = this.chartInterval.apiInterval();
      this.priceScalePersistence.clearSavedRange(
        key,
        sel.symbol,
        sel.exchangeId,
      );
      if (interval) {
        this.priceScalePersistence.clearSavedRange(
          key,
          sel.symbol,
          sel.exchangeId,
          interval,
        );
      }
    }
    this.layoutService.setSectionChartType(sectionId, type);
  }

  protected onRemoveSection(id: string): void {
    this.priceCandleModeService.removeSection(id);
    this.layoutService.removeSection(id);
  }

  protected onMoveUp(id: string): void {
    this.layoutService.moveSectionUp(id);
  }

  protected onMoveDown(id: string): void {
    this.layoutService.moveSectionDown(id);
  }

  protected startResize(
    event: MouseEvent,
    topSectionId: string,
    bottomSectionId: string,
  ): void {
    event.preventDefault();
    event.stopPropagation();
    this.resizeTopId = topSectionId;
    this.resizeBottomId = bottomSectionId;
    this.lastClientY = event.clientY;
    this.moveListener = (e: MouseEvent) => this.onResizeMove(e);
    this.upListener = () => this.stopResize();
    window.addEventListener('mousemove', this.moveListener);
    window.addEventListener('mouseup', this.upListener);
  }

  private onResizeMove(event: MouseEvent): void {
    if (this.resizeTopId === null || this.resizeBottomId === null) return;
    const container = this.containerRef()?.nativeElement;
    if (!container) return;
    const totalHeight = container.clientHeight;
    if (totalHeight <= 0) return;
    const deltaPx = event.clientY - this.lastClientY;
    this.lastClientY = event.clientY;
    const deltaRatio = deltaPx / totalHeight;
    this.layoutService.adjustRatios(
      this.resizeTopId,
      this.resizeBottomId,
      deltaRatio,
      totalHeight,
    );
  }

  private stopResize(): void {
    this.resizeTopId = null;
    this.resizeBottomId = null;
    if (this.moveListener) {
      window.removeEventListener('mousemove', this.moveListener);
      this.moveListener = null;
    }
    if (this.upListener) {
      window.removeEventListener('mouseup', this.upListener);
      this.upListener = null;
    }
    this.layoutService.persistLayout();
  }

  /** Handles document mouse up. */
  @HostListener('document:mouseup')
  onDocumentMouseUp(): void {
    if (this.resizeTopId !== null || this.resizeBottomId !== null) {
      this.stopResize();
    }
  }

  private lastTailProbeAt = 0;

  private static readonly TAIL_CROSSHAIR_PROBE_THROTTLE_MS = 500;
  private static readonly TAIL_ZONE_FRACTION = 0.15;

  private resolveReferencePricePaneId(): string | null {
    for (const section of this.layoutService.sections()) {
      if (section.chartType === 'price') {
        return priceChartSyncId(section.id);
      }
    }
    return null;
  }

  private maybeProbeTailAlignment(crosshairX: number, plotWidth: number): void {
    if (!this.loadDiagnostics.isEnabled() || plotWidth <= 0) {
      return;
    }
    const tailStart =
      plotWidth * (1 - CenterSectionsComponent.TAIL_ZONE_FRACTION);
    if (crosshairX < tailStart) {
      return;
    }
    const now = Date.now();
    if (
      now - this.lastTailProbeAt <
      CenterSectionsComponent.TAIL_CROSSHAIR_PROBE_THROTTLE_MS
    ) {
      return;
    }
    this.lastTailProbeAt = now;
    const candleCount = this.chartData().candles.length;
    this.loadDiagnostics.log('tail_crosshair_probe', {
      crosshairX,
      plotWidth,
      tailStart,
      candleCount,
      panes: this.timeScaleSync.snapshotAllPaneAlignments(candleCount),
    });
  }
}
