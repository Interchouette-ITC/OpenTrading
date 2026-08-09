// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  AfterViewInit,
  inject,
  OnInit,
  OnDestroy,
  signal,
  computed,
  effect,
  HostListener,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { interval } from 'rxjs';
import { SidebarComponent } from '../sidebar/sidebar.component';
import { CenterSectionsComponent } from '../center-sections/center-sections.component';
import { ChartIntervalToolbarComponent } from '../chart-interval-toolbar/chart-interval-toolbar.component';
import { TopbarBrandComponent } from '../topbar-brand/topbar-brand.component';
import { ScreenshotModalComponent } from '../screenshot-modal/screenshot-modal.component';
import type { ScreenshotCaptureRequest } from '../screenshot-modal/screenshot-modal.component';
import { FULL_CENTER_LABEL } from '../screenshot-modal/screenshot-modal.component';
import { ImagePreviewModalComponent } from '../image-preview-modal/image-preview-modal.component';
import { LegalDisclaimerComponent } from '../legal-disclaimer/legal-disclaimer.component';
import { AboutOpenTradingComponent } from '../about-opentrading/about-opentrading.component';
import { SupportDevelopmentComponent } from '../support-development/support-development.component';
import { FeedbackComponent } from '../feedback/feedback.component';
import { LlmSettingsModalHostComponent } from '../llm-settings-modal-host/llm-settings-modal-host.component';
import { AppSettingsModalHostComponent } from '../app-settings-modal-host/app-settings-modal-host.component';
import { AlertSoundsModalHostComponent } from '../alert-sounds-modal-host/alert-sounds-modal-host.component';
import { PrecomputeConfigModalHostComponent } from '../precompute-config-modal-host/precompute-config-modal-host.component';
import { SCREENSHOT_FROM_DATA_CHART_TYPES } from '../../core/types/center-chart.types';

const ALL_CHART_TYPES = SCREENSHOT_FROM_DATA_CHART_TYPES;
import { UTC_CLOCK_INTERVAL_MS } from '../../core/constants/api.constants';
import { PX_PER_REM } from '../../core/constants/chart.constants';
import { WidgetbarLayoutService } from '../../core/shell/widgetbar-layout.service';
import { CenterSectionsLayoutService } from '../../core/shell/center-sections-layout.service';
import { ChartSelectionService } from '../../core/chart/load/chart-selection.service';
import { ChartIntervalService } from '../../core/chart/load/chart-interval.service';
import {
  ScreenshotService,
  type ScreenshotImage,
} from '../../core/shell/screenshot.service';
import { ScreenshotModalSyncService } from '../../core/shell/screenshot-modal-sync.service';
import { ScreenshotCrossWindowService } from '../../core/shell/screenshot-cross-window.service';
import { PatternRecoCrossWindowService } from '../../core/pattern/pattern-reco-cross-window.service';
import { ChartExportService } from '../../core/chart/load/chart-export.service';
import { SectionScreenshotCaptureService } from '../../core/shell/section-screenshot-capture.service';
import { CENTER_CHART_TYPE_LABELS } from '../../core/types/center-chart.types';
import type { ExportableChartType } from '../../core/types/center-chart.types';
import { TIMEFRAME_OPTIONS } from '../../core/types/timeframe.types';
import type { OpenTradingWasm } from 'open-trading-wasm';
import { OPEN_TRADING_WASM_TOKEN } from '../../core/wasm/wasm.factory';
import { ChartTimeScaleSyncService } from '../../core/chart/sync/chart-time-scale-sync.service';
import { ElectronMainMenuActionsService } from '../../core/shell/electron-main-menu-actions.service';
import { AppMenuActionsService } from '../../core/shell/app-menu-actions.service';
import { AssetImageCacheService } from '../../core/market/asset-image-cache.service';
import { DesktopShellService } from '../../core/shell/desktop-shell.service';
import { CandleAlertEvaluatorService } from '../../core/alerts/candle-alert-evaluator.service';
import { AlertStoreService } from '../../core/alerts/alert-store.service';
import { ThemeService } from '../../core/shell/theme.service';
import { ClockDisplayService } from '../../core/shell/clock-display.service';
import { bootDiagnostics } from '../../core/shell/boot-diagnostics';
import { CssVarsDirective } from '../../core/directives/css-vars.directive';

/** MainLayoutComponent — public API. */
@Component({
  selector: 'app-main-layout',
  standalone: true,
  imports: [
    SidebarComponent,
    CenterSectionsComponent,
    ChartIntervalToolbarComponent,
    TopbarBrandComponent,
    ScreenshotModalComponent,
    ImagePreviewModalComponent,
    LegalDisclaimerComponent,
    AboutOpenTradingComponent,
    SupportDevelopmentComponent,
    FeedbackComponent,
    LlmSettingsModalHostComponent,
    AppSettingsModalHostComponent,
    AlertSoundsModalHostComponent,
    PrecomputeConfigModalHostComponent,
    DatePipe,
    CssVarsDirective,
  ],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MainLayoutComponent implements OnInit, OnDestroy, AfterViewInit {
  private readonly widgetbarLayout = inject(WidgetbarLayoutService);
  private readonly centerSectionsLayout = inject(CenterSectionsLayoutService);
  readonly chartSelection = inject(ChartSelectionService);
  private readonly chartInterval = inject(ChartIntervalService);
  private readonly screenshotService = inject(ScreenshotService);
  private readonly screenshotModalSync = inject(ScreenshotModalSyncService);
  private readonly screenshotCrossWindow = inject(ScreenshotCrossWindowService);
  private readonly patternRecoCrossWindow = inject(
    PatternRecoCrossWindowService,
  );
  private readonly chartExportService = inject(ChartExportService);
  private readonly sectionScreenshotCapture = inject(
    SectionScreenshotCaptureService,
  );
  private readonly chartTimeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly openTradingWasm = inject<OpenTradingWasm>(
    OPEN_TRADING_WASM_TOKEN,
  );
  private readonly mainMenuActions = inject(ElectronMainMenuActionsService);
  private readonly appMenuActions = inject(AppMenuActionsService);
  private readonly assetImageCache = inject(AssetImageCacheService);
  private readonly desktopShell = inject(DesktopShellService);
  protected readonly themeService = inject(ThemeService);
  protected readonly clockDisplay = inject(ClockDisplayService);
  private bootShellHandled = false;

  /** Collapsed = only icon column visible (no min-width from resize). */
  private static readonly SIDEBAR_COLLAPSED_REM = 2.5;

  protected readonly sidebarWidth = signal(this.getInitialSidebarWidth());
  protected readonly utcNow = signal(new Date());
  protected readonly showScreenshotModal = signal(false);
  protected readonly screenshotResultView = signal(false);
  protected readonly captureInProgress = signal(false);
  /** Error message when capture fails (e.g. no symbol for from-data). */
  protected readonly screenshotCaptureError = signal<string | null>(null);
  /** When true, the AI chat popup has its screenshot modal open; we disable the topbar screenshot button. */
  protected readonly popupScreenshotModalOpen = signal(false);
  protected readonly allChartTypes = ALL_CHART_TYPES;
  /** Chart types that currently have a section (for "in view" label in modal). */
  protected readonly inViewChartTypes = computed(() =>
    this.centerSectionsLayout.sections().map((s) => s.chartType),
  );
  /** Topbar button aria-label: shows checked count and stored images count when either > 0. */
  protected readonly screenshotCheckedLabel = computed(() => {
    const checked = this.screenshotService.screenshotCheckedCount();
    if (checked <= 0) return 'Screenshot charts';
    return `Screenshot charts (${checked} checked)`;
  });
  private readonly destroyRef = inject(DestroyRef);

  private getInitialSidebarWidth(): number {
    return this.widgetbarLayout.getSidebarCollapsed()
      ? MainLayoutComponent.SIDEBAR_COLLAPSED_REM
      : this.widgetbarLayout.getSidebarWidthRem();
  }

  protected readonly isSidebarCollapsed = computed(
    () =>
      this.sidebarWidth() <= MainLayoutComponent.SIDEBAR_COLLAPSED_REM + 0.01,
  );

  private resizeStartX = 0;
  private resizeStartWidth = 0;
  private isResizing = false;
  private moveListener: ((e: MouseEvent) => void) | null = null;
  private upListener: (() => void) | null = null;

  /** Constructs the instance. */
  constructor() {
    bootDiagnostics.mark('main_layout_constructed');
    inject(CandleAlertEvaluatorService);
    inject(AlertStoreService).ensureInitialized();
    effect(() => {
      this.screenshotModalSync.setMyModalOpen(this.showScreenshotModal());
    });
    effect(() => {
      if (this.mainMenuActions.screenshotRequest() > 0) {
        this.openScreenshotModal();
      }
    });
  }

  /** Lifecycle: ngOnInit. */
  ngOnInit(): void {
    this.openTradingWasm.hello();
    this.screenshotModalSync.otherWindowModalOpen$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((open) => this.popupScreenshotModalOpen.set(open));
    interval(UTC_CLOCK_INTERVAL_MS)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.utcNow.set(new Date()));
  }

  /** Lifecycle: ngAfterViewInit. */
  ngAfterViewInit(): void {
    if (this.bootShellHandled) {
      return;
    }
    this.bootShellHandled = true;
    requestAnimationFrame(() => {
      this.assetImageCache.scheduleWarmUp();
      this.desktopShell.notifyAppReady();
    });
  }

  /** Lifecycle: ngOnDestroy. */
  ngOnDestroy(): void {
    this.stopResize();
  }

  protected startResize(event: MouseEvent): void {
    event.preventDefault();
    this.isResizing = true;
    this.resizeStartX = event.clientX;
    this.resizeStartWidth = this.sidebarWidth();
    this.moveListener = (e: MouseEvent) => this.onResizeMove(e);
    this.upListener = () => this.stopResize();
    window.addEventListener('mousemove', this.moveListener);
    window.addEventListener('mouseup', this.upListener);
  }

  private onResizeMove(event: MouseEvent): void {
    if (!this.isResizing) return;
    const deltaPx = this.resizeStartX - event.clientX;
    const deltaRem = deltaPx / PX_PER_REM;
    const { minRem, maxRem } = this.widgetbarLayout;
    const next = Math.min(
      maxRem,
      Math.max(minRem, this.resizeStartWidth + deltaRem),
    );
    this.sidebarWidth.set(next);
  }

  private stopResize(): void {
    this.isResizing = false;
    if (this.moveListener) {
      window.removeEventListener('mousemove', this.moveListener);
      this.moveListener = null;
    }
    if (this.upListener) {
      window.removeEventListener('mouseup', this.upListener);
      this.upListener = null;
    }
    this.widgetbarLayout.saveSidebarWidthRem(this.sidebarWidth());
  }

  /** Handles document mouse up. */
  @HostListener('document:mouseup')
  onDocumentMouseUp(): void {
    if (this.isResizing) this.stopResize();
  }

  protected onToggleSidebar(): void {
    const current = this.sidebarWidth();
    const collapsedRem = MainLayoutComponent.SIDEBAR_COLLAPSED_REM;
    if (current <= collapsedRem + 0.01) {
      this.sidebarWidth.set(this.widgetbarLayout.getSidebarWidthRem());
      this.widgetbarLayout.saveSidebarCollapsed(false);
    } else {
      this.sidebarWidth.set(collapsedRem);
      this.widgetbarLayout.saveSidebarCollapsed(true);
    }
  }

  protected onExpandSidebar(): void {
    this.sidebarWidth.set(this.widgetbarLayout.getSidebarWidthRem());
    this.widgetbarLayout.saveSidebarCollapsed(false);
  }

  protected onAddSection(): void {
    this.centerSectionsLayout.addSection();
  }

  protected openScreenshotModal(): void {
    this.screenshotCaptureError.set(null);
    this.showScreenshotModal.set(true);
    this.screenshotResultView.set(false);
  }

  protected onScreenshotModalClosed(): void {
    this.showScreenshotModal.set(false);
    this.screenshotResultView.set(false);
  }

  protected openAiChatPanel(): void {
    this.appMenuActions.dispatch('openAiChat');
  }

  protected onScreenshotCaptureAgain(): void {
    this.screenshotResultView.set(false);
  }

  protected onScreenshotCaptureRequest(req: ScreenshotCaptureRequest): void {
    this.captureInProgress.set(true);
    this.screenshotCaptureError.set(null);
    this.runScreenshotCapture(req).then(
      () => {
        this.captureInProgress.set(false);
        this.screenshotResultView.set(true);
      },
      (err: unknown) => {
        this.captureInProgress.set(false);
        const message = err instanceof Error ? err.message : 'Capture failed';
        this.screenshotCaptureError.set(message);
      },
    );
  }

  private async runScreenshotCapture(
    req: ScreenshotCaptureRequest,
  ): Promise<void> {
    const results: ScreenshotImage[] = [];
    const captureTimeframeLabel = this.formatIntervalLabel(
      this.chartInterval.apiInterval(),
    );
    const captureSel = this.chartSelection.selection();
    const captureSymbol = captureSel?.symbol;
    const captureExchangeId = captureSel?.exchangeId;

    const sectionCaptures =
      await this.sectionScreenshotCapture.captureSectionsInView(req.sectionIds);
    results.push(...sectionCaptures);

    const fromDataRequests = req.exportFromDataRequests ?? [];
    if (fromDataRequests.length > 0) {
      const sel = this.chartSelection.selection();
      if (!sel?.symbol) {
        throw new Error(
          'Select a symbol (e.g. from the watchlist) to capture charts from data.',
        );
      }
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
            const label =
              intervals.length > 0
                ? `${labelBase} (from data, ${this.formatIntervalLabel(
                    intervalApi,
                  )})`
                : `${labelBase} (from data)`;
            results.push({
              label,
              blob,
              origin: 'from data',
              timeframe: this.formatIntervalLabel(intervalApi),
              symbol: captureSel?.symbol,
              exchange_id: captureSel?.exchangeId,
              chartType,
            });
          } catch (err) {
            console.error(
              '[screenshot] from-data export failed',
              chartType,
              err,
            );
          }
        }
      }
    } else {
      const exportTypes = req.exportFromDataTypes ?? [];
      if (exportTypes.length > 0) {
        const sel = this.chartSelection.selection();
        if (!sel?.symbol) {
          throw new Error(
            'Select a symbol (e.g. from the watchlist) to capture charts from data.',
          );
        }
        const intervalApi = this.chartInterval.apiInterval();
        for (const chartType of exportTypes) {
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
            results.push({
              label: `${label} (from data, ${captureTimeframeLabel})`,
              blob,
              origin: 'from data',
              timeframe: captureTimeframeLabel,
              symbol: captureSel?.symbol,
              exchange_id: captureSel?.exchangeId,
              chartType,
            });
          } catch (err) {
            console.error(
              '[screenshot] from-data export failed',
              chartType,
              err,
            );
          }
        }
      }
    }

    if (req.fullCenter) {
      try {
        const blob = await this.screenshotService.captureFullCenter();
        results.push({
          label: `${FULL_CENTER_LABEL} (in view, ${captureTimeframeLabel})`,
          blob,
          origin: 'in view',
          timeframe: captureTimeframeLabel,
          symbol: captureSymbol,
          exchange_id: captureExchangeId,
          chartType: undefined,
        });
      } catch (err) {
        console.error('[screenshot] full-center capture failed', err);
      }
    }

    this.screenshotService.setStoredImages(results);
    this.screenshotCrossWindow.pushToPopup();
    this.screenshotCrossWindow.openScreenshotListInPopup();
  }

  private formatIntervalLabel(intervalApi: string): string {
    const opt = TIMEFRAME_OPTIONS.find((o) => o.apiInterval === intervalApi);
    return opt?.label ?? intervalApi;
  }
}
