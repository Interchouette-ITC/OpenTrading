// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { PRICE_CHART_CONTAINER_SELECTOR } from '../constants/chart.constants';
import { CENTER_CHART_TYPE_LABELS } from '../types/center-chart.types';
import { TIMEFRAME_OPTIONS } from '../types/timeframe.types';
import { ChartIntervalService } from '../chart/load/chart-interval.service';
import { ChartSelectionService } from '../chart/load/chart-selection.service';
import { CenterSectionsLayoutService } from './center-sections-layout.service';
import { CenterOhlcLoadService } from '../chart/load/center-ohlc-load.service';
import { ChartTimeScaleSyncService } from '../chart/sync/chart-time-scale-sync.service';
import { PatternRecognitionService } from '../pattern/pattern-recognition.service';
import { triggerBlobDownload } from '../pattern/pattern-download.util';
import { ScreenshotService, type ScreenshotImage } from './screenshot.service';
import { resolvePatternRecoChartViewport } from '../chart/sync/chart-viewport.util';
import { PatternCompositeWorkerService } from '../workers/pattern-composite-worker.service';
import {
  measurePlotRectFromChartContainer,
  type PlotRect,
} from '../pattern/pattern-viewport-pixel.util';

/** Captures in-view center section chart canvases from the live DOM. */
@Injectable({
  providedIn: 'root',
})
export class SectionScreenshotCaptureService {
  private readonly screenshotService = inject(ScreenshotService);
  private readonly layoutService = inject(CenterSectionsLayoutService);
  private readonly chartSelection = inject(ChartSelectionService);
  private readonly chartInterval = inject(ChartIntervalService);
  private readonly ohlcLoad = inject(CenterOhlcLoadService);
  private readonly chartTimeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly patternCompositeWorker = inject(
    PatternCompositeWorkerService,
  );

  /** Captures one center section by id; throws when the section element is missing. */
  async captureSectionInView(sectionId: string): Promise<ScreenshotImage> {
    const sections = this.layoutService.sections();
    const section = sections.find((s) => s.id === sectionId);
    const el = this.screenshotService.getSectionElement(sectionId);
    if (!el) {
      throw new Error(`Chart section ${sectionId} is not visible`);
    }
    const captureTimeframeLabel = this.formatIntervalLabel(
      this.chartInterval.apiInterval(),
    );
    const captureSel = this.chartSelection.selection();
    const blob = await this.screenshotService.captureElement(el);
    const chartType = section?.chartType;
    const label =
      section != null && chartType != null
        ? `${CENTER_CHART_TYPE_LABELS[chartType]} (in view, ${captureTimeframeLabel})`
        : `Section ${sectionId}`;
    return {
      label,
      blob,
      origin: 'in view',
      timeframe: captureTimeframeLabel,
      symbol: captureSel?.symbol,
      exchange_id: captureSel?.exchangeId,
      chartType,
    };
  }

  /** Captures the pattern reco chart canvas (candles + overlays), not section chrome. */
  async capturePatternRecoChartCanvas(): Promise<ScreenshotImage> {
    const sectionId = this.layoutService.patternRecoSectionId();
    if (sectionId == null) {
      throw new Error('No Plan + Pattern reco section in chart view');
    }
    const sectionEl = this.screenshotService.getSectionElement(sectionId);
    if (!sectionEl) {
      throw new Error(`Chart section ${sectionId} is not visible`);
    }
    const chartContainer = sectionEl.querySelector(
      PRICE_CHART_CONTAINER_SELECTOR,
    );
    if (!(chartContainer instanceof HTMLElement)) {
      throw new Error('Plan + Pattern reco chart container not found');
    }
    const sections = this.layoutService.sections();
    const section = sections.find((s) => s.id === sectionId);
    const captureTimeframeLabel = this.formatIntervalLabel(
      this.chartInterval.apiInterval(),
    );
    const captureSel = this.chartSelection.selection();
    let blob = await this.screenshotService.captureElement(chartContainer);
    const pattern = this.patternRecognition.getLatest()?.patterns?.[0];
    if (pattern?.name) {
      blob = await this.patternCompositeWorker.compositeBadge(blob, {
        name: pattern.name,
        bias: pattern.bias ?? 'neutral',
      });
    }
    const chartViewport = resolvePatternRecoChartViewport(
      sectionId,
      this.ohlcLoad.data().candles,
      this.chartTimeScaleSync,
    );
    const chartType = section?.chartType;
    const label =
      section != null && chartType != null
        ? `${CENTER_CHART_TYPE_LABELS[chartType]} (in view, ${captureTimeframeLabel})`
        : `Plan + Pattern reco (${captureTimeframeLabel})`;
    return {
      label,
      blob,
      origin: 'in view',
      timeframe: captureTimeframeLabel,
      symbol: captureSel?.symbol,
      exchange_id: captureSel?.exchangeId,
      chartType: 'patternReco',
      chartViewport: chartViewport ?? undefined,
    };
  }

  /** Captures the single pattern reco section when present. */
  async capturePatternRecoSectionInView(): Promise<ScreenshotImage> {
    return this.capturePatternRecoChartCanvas();
  }

  /** Maps chart-container canvas layout to plot pixels for a capture size. */
  measurePatternRecoPlotRect(
    imageWidth: number,
    imageHeight: number,
  ): PlotRect | null {
    const sectionId = this.layoutService.patternRecoSectionId();
    if (sectionId == null) {
      return null;
    }
    const sectionEl = this.screenshotService.getSectionElement(sectionId);
    if (!sectionEl) {
      return null;
    }
    const chartContainer = sectionEl.querySelector(
      PRICE_CHART_CONTAINER_SELECTOR,
    );
    if (!(chartContainer instanceof HTMLElement)) {
      return null;
    }
    return measurePlotRectFromChartContainer(
      chartContainer,
      imageWidth,
      imageHeight,
    );
  }

  /** Captures a section in view and triggers an immediate PNG download. */
  async downloadSectionSnapshot(sectionId: string): Promise<void> {
    const image = await this.captureSectionInView(sectionId);
    const filename = this.screenshotService.buildPngFilename(image.label);
    triggerBlobDownload(image.blob, filename);
  }

  /** Captures multiple sections; skips ids whose DOM element is missing. */
  async captureSectionsInView(
    sectionIds: string[],
  ): Promise<ScreenshotImage[]> {
    const results: ScreenshotImage[] = [];
    for (const sectionId of sectionIds) {
      try {
        results.push(await this.captureSectionInView(sectionId));
      } catch (err) {
        console.error('[screenshot] section capture failed', sectionId, err);
      }
    }
    return results;
  }

  private formatIntervalLabel(intervalApi: string): string {
    const opt = TIMEFRAME_OPTIONS.find((o) => o.apiInterval === intervalApi);
    return opt?.label ?? intervalApi;
  }
}
