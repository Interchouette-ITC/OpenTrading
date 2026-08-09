// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AiChatPanelComponent } from '../ai-chat-panel/ai-chat-panel.component';
import { ScreenshotModalComponent } from '../screenshot-modal/screenshot-modal.component';
import { ImagePreviewModalComponent } from '../image-preview-modal/image-preview-modal.component';
import { LegalDisclaimerComponent } from '../legal-disclaimer/legal-disclaimer.component';
import { AboutOpenTradingComponent } from '../about-opentrading/about-opentrading.component';
import { FeedbackComponent } from '../feedback/feedback.component';
import { LlmSettingsModalHostComponent } from '../llm-settings-modal-host/llm-settings-modal-host.component';
import { PrecomputeConfigModalHostComponent } from '../precompute-config-modal-host/precompute-config-modal-host.component';
import type { ScreenshotCaptureRequest } from '../screenshot-modal/screenshot-modal.component';
import { FULL_CENTER_LABEL } from '../screenshot-modal/screenshot-modal.component';
import { CenterSectionsLayoutService } from '../../core/shell/center-sections-layout.service';
import {
  ScreenshotService,
  type ScreenshotImage,
} from '../../core/shell/screenshot.service';
import { ScreenshotModalSyncService } from '../../core/shell/screenshot-modal-sync.service';
import { ScreenshotCrossWindowService } from '../../core/shell/screenshot-cross-window.service';
import { ChartExportService } from '../../core/chart/load/chart-export.service';
import type { ExportableChartType } from '../../core/types/center-chart.types';
import { ChartSelectionService } from '../../core/chart/load/chart-selection.service';
import { ChartIntervalService } from '../../core/chart/load/chart-interval.service';
import {
  CENTER_CHART_TYPE_LABELS,
  SCREENSHOT_FROM_DATA_CHART_TYPES,
} from '../../core/types/center-chart.types';
import { TIMEFRAME_OPTIONS } from '../../core/types/timeframe.types';
import { ElectronAiChatMenuActionsService } from '../../core/ai/electron-ai-chat-menu-actions.service';

const POPUP_CHART_TYPES = SCREENSHOT_FROM_DATA_CHART_TYPES;

/** AiChatWindowComponent — public API. */
@Component({
  selector: 'app-ai-chat-window',
  standalone: true,
  imports: [
    AiChatPanelComponent,
    ScreenshotModalComponent,
    ImagePreviewModalComponent,
    LegalDisclaimerComponent,
    AboutOpenTradingComponent,
    FeedbackComponent,
    LlmSettingsModalHostComponent,
    PrecomputeConfigModalHostComponent,
  ],
  template: `
    <app-ai-chat-panel
      [isOpen]="true"
      [standaloneWindow]="true"
      [screenshotCaptureDisabled]="mainScreenshotModalOpen()"
      (closed)="onClose()"
      (screenshotCaptureClick)="openScreenshotModal()"
    />
    <app-screenshot-modal
      [isOpen]="showScreenshotModal()"
      [resultView]="screenshotResultView()"
      [captureInProgress]="captureInProgress()"
      [showFullCenter]="false"
      [chartTypesForExport]="popupChartTypes"
      (closed)="onScreenshotModalClosed()"
      (captureRequest)="onScreenshotCaptureRequest($event)"
      (captureAgain)="onScreenshotCaptureAgain()"
    />
    <app-image-preview-modal />
    <app-legal-disclaimer />
    <app-about-opentrading />
    <app-feedback />
    <app-llm-settings-modal-host />
    <app-precompute-config-modal-host />
  `,
  styles: [
    `
      :host {
        display: block;
        block-size: 100vh;
        inline-size: 100%;
      }
    `,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AiChatWindowComponent {
  private readonly centerSectionsLayout = inject(CenterSectionsLayoutService);
  private readonly screenshotService = inject(ScreenshotService);
  private readonly screenshotModalSync = inject(ScreenshotModalSyncService);
  private readonly screenshotCrossWindow = inject(ScreenshotCrossWindowService);
  private readonly chartExportService = inject(ChartExportService);
  private readonly chartSelection = inject(ChartSelectionService);
  private readonly chartInterval = inject(ChartIntervalService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly aiChatMenuActions = inject(ElectronAiChatMenuActionsService);

  protected readonly showScreenshotModal = signal(false);
  protected readonly screenshotResultView = signal(false);
  protected readonly captureInProgress = signal(false);
  /** When true, the main window has its screenshot modal open; we disable the capture button. */
  protected readonly mainScreenshotModalOpen = signal(false);
  readonly popupChartTypes = POPUP_CHART_TYPES;

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      this.screenshotModalSync.setMyModalOpen(this.showScreenshotModal());
    });
    effect(() => {
      if (this.aiChatMenuActions.screenshotRequest() > 0) {
        this.openScreenshotModal();
      }
    });
    this.screenshotModalSync.otherWindowModalOpen$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((open) => this.mainScreenshotModalOpen.set(open));
  }

  /** Handles close. */
  onClose(): void {
    window.close();
  }

  /** Opens screenshot modal. */
  openScreenshotModal(): void {
    this.showScreenshotModal.set(true);
    this.screenshotResultView.set(false);
  }

  /** Handles screenshot modal closed. */
  onScreenshotModalClosed(): void {
    this.showScreenshotModal.set(false);
    this.screenshotResultView.set(false);
  }

  /** Handles screenshot capture request. */
  onScreenshotCaptureRequest(req: ScreenshotCaptureRequest): void {
    this.captureInProgress.set(true);
    this.runScreenshotCapture(req).then(
      () => {
        this.captureInProgress.set(false);
        this.showScreenshotModal.set(false);
        this.screenshotResultView.set(false);
      },
      () => {
        this.captureInProgress.set(false);
      },
    );
  }

  /** Handles screenshot capture again. */
  onScreenshotCaptureAgain(): void {
    this.screenshotResultView.set(false);
  }

  private async runScreenshotCapture(
    req: ScreenshotCaptureRequest,
  ): Promise<void> {
    const fromDataRequests = req.exportFromDataRequests ?? [];
    if (fromDataRequests.length > 0) {
      const sel = this.chartSelection.selection();
      if (!sel?.symbol) {
        throw new Error('No symbol selected');
      }
      const toAdd: ScreenshotImage[] = [];
      const defaultIntervalApi = this.chartInterval.apiInterval();
      for (const { chartType, intervals } of fromDataRequests) {
        const intervalList =
          intervals.length > 0 ? intervals : [defaultIntervalApi];
        for (const intervalApi of intervalList) {
          try {
            const blob = await this.chartExportService.exportChart(
              {
                symbol: sel.symbol,
                exchangeId: sel.exchangeId,
                marketType: sel.marketType,
                intervalApi,
                chartType: chartType as ExportableChartType,
              },
              null,
            );
            const labelBase =
              CENTER_CHART_TYPE_LABELS[
                chartType as keyof typeof CENTER_CHART_TYPE_LABELS
              ] ?? chartType;
            const label = `${labelBase} (from data, ${this.formatIntervalLabel(
              intervalApi,
            )})`;
            toAdd.push({
              label,
              blob,
              origin: 'from data',
              timeframe: this.formatIntervalLabel(intervalApi),
              symbol: sel.symbol,
              exchange_id: sel.exchangeId,
              chartType,
            });
          } catch (err) {
            console.error(
              `Chart export failed for ${chartType}:`,
              err instanceof Error ? err.message : err,
            );
          }
        }
      }
      this.screenshotService.setStoredImages(toAdd);
      this.screenshotCrossWindow.pushToMain();
      return;
    }

    const types = req.exportFromDataTypes ?? [];
    if (types.length > 0) {
      const sel = this.chartSelection.selection();
      const intervalApi = this.chartInterval.apiInterval();
      const captureTimeframeLabel = this.formatIntervalLabel(intervalApi);
      if (!sel?.symbol) {
        throw new Error('No symbol selected');
      }
      const toAdd: ScreenshotImage[] = [];
      for (const chartType of types) {
        try {
          const blob = await this.chartExportService.exportChart(
            {
              symbol: sel.symbol,
              exchangeId: sel.exchangeId,
              marketType: sel.marketType,
              intervalApi,
              chartType: chartType as ExportableChartType,
            },
            null,
          );
          const label =
            CENTER_CHART_TYPE_LABELS[
              chartType as keyof typeof CENTER_CHART_TYPE_LABELS
            ] ?? chartType;
          toAdd.push({
            label: `${label} (from data, ${captureTimeframeLabel})`,
            blob,
            origin: 'from data',
            timeframe: captureTimeframeLabel,
            symbol: sel.symbol,
            exchange_id: sel.exchangeId,
            chartType,
          });
        } catch (err) {
          console.error(
            `Chart export failed for ${chartType}:`,
            err instanceof Error ? err.message : err,
          );
        }
      }
      this.screenshotService.setStoredImages(toAdd);
      this.screenshotCrossWindow.pushToMain();
      return;
    }

    const sections = this.centerSectionsLayout.sections();
    const results: ScreenshotImage[] = [];

    for (const sectionId of req.sectionIds) {
      const section = sections.find((s) => s.id === sectionId);
      const el = this.screenshotService.getSectionElement(sectionId);
      if (!el) continue;
      try {
        const blob = await this.screenshotService.captureElement(el);
        const label =
          section != null
            ? CENTER_CHART_TYPE_LABELS[section.chartType]
            : `Section ${sectionId}`;
        results.push({ label, blob, origin: 'in view' });
      } catch {
        // Skip section on capture failure
      }
    }

    if (req.fullCenter) {
      try {
        const blob = await this.screenshotService.captureFullCenter();
        const tf = this.formatIntervalLabel(this.chartInterval.apiInterval());
        results.push({
          label: `${FULL_CENTER_LABEL} (in view, ${tf})`,
          blob,
          origin: 'in view',
          timeframe: tf,
        });
      } catch {
        // Skip full-center capture on failure
      }
    }

    this.screenshotService.setStoredImages(results);
    this.screenshotCrossWindow.pushToMain();
  }

  private formatIntervalLabel(intervalApi: string): string {
    const opt = TIMEFRAME_OPTIONS.find((o) => o.apiInterval === intervalApi);
    return opt?.label ?? intervalApi;
  }
}
