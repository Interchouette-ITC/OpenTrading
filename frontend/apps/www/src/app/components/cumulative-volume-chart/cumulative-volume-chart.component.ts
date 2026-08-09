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
} from '@angular/core';
import type { OhlcCandle } from '../../core/chart/load/chart.service';
import { ChartScaleActionsService } from '../../core/chart/scale/chart-scale-actions.service';
import { attachContextMenuCloseListeners } from '../../core/shell/context-menu-close.util';
import { SectionScreenshotCaptureService } from '../../core/shell/section-screenshot-capture.service';
import { handleChartContextMenuSnapshot } from '../../core/chart/scale/chart-context-menu-snapshot.util';
import { ChartShellComponent } from '../chart-shell/chart-shell.component';
import {
  IndicatorPaneController,
  provideIndicatorPane,
  CUMULATIVE_VOLUME_INDICATOR_RECIPE,
} from '../../core/chart/indicators';
import { runWhenChartContainerReady } from '../../core/chart/load/chart-container-ready.util';

/** CumulativeVolumeChartComponent — public API. */
@Component({
  selector: 'app-cumulative-volume-chart',
  standalone: true,
  imports: [ChartShellComponent],
  providers: provideIndicatorPane(CUMULATIVE_VOLUME_INDICATOR_RECIPE),
  templateUrl: './cumulative-volume-chart.component.html',
  styleUrl: './cumulative-volume-chart.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CumulativeVolumeChartComponent implements OnDestroy {
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly chartScaleActions = inject(ChartScaleActionsService);
  private readonly sectionScreenshotCapture = inject(SectionScreenshotCaptureService);
  private readonly indicatorPane = inject(IndicatorPaneController);
  private readonly containerRef =
    viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  private readonly chartShellRef = viewChild(ChartShellComponent);

  readonly contextMenuOpen = signal(false);
  readonly contextMenuPosition = signal({ x: 0, y: 0 });

  readonly symbol = input.required<string>();
  readonly exchangeId = input.required<number>();
  readonly candles = input<OhlcCandle[]>([]);
  readonly loading = input<boolean>(false);
  readonly error = input<boolean>(false);
  readonly sectionId = input<string | null>(null);
  readonly autoFitOnInit = input<boolean>(false);
  readonly showTimeAxis = input<boolean>(true);

  private contextMenuCloseListeners: (() => void) | null = null;

  /** Constructs the instance. */
  constructor() {
    effect((onCleanup) => {
      if (this.loading()) {
        return;
      }
      const candles = this.candles();
      if (candles.length === 0) return;
      const handle = runWhenChartContainerReady(
        () => this.containerRef()?.nativeElement,
        (container) => {
          this.indicatorPane.update(container, {
            symbol: this.symbol(),
            exchangeId: this.exchangeId(),
            candles,
            loading: this.loading(),
            sectionId: this.sectionId(),
            autoFitOnInit: this.autoFitOnInit(),
            showTimeAxis: this.showTimeAxis(),
          });
        },
      );
      onCleanup(() => handle.abort());
    });
  }

  /** Lifecycle: ngOnDestroy. */
  ngOnDestroy(): void {
    this.indicatorPane.destroy(this.sectionId());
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

  protected onAutoFitPriceScale(): void {
    const adapter =
      this.indicatorPane.getChartScaleAdapter();
    if (
      !adapter.getChart() ||
      !adapter.getMainSeries() ||
      this.candles().length === 0
    ) {
      this.closeContextMenu();
      return;
    }
    this.indicatorPane.onAutoFitPriceScale();
    this.closeContextMenu();
  }

  protected onResetPriceScale(): void {
    const adapter =
      this.indicatorPane.getChartScaleAdapter();
    if (
      !adapter.getMainSeries() ||
      !this.symbol() ||
      this.candles().length === 0
    ) {
      this.closeContextMenu();
      return;
    }
    this.indicatorPane.onResetPriceScale();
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
