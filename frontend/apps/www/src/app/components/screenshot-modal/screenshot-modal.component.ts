// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  HostBinding,
  effect,
  inject,
  input,
  output,
  signal,
  computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from '../modal/modal.component';
import { CenterSectionsLayoutService } from '../../core/shell/center-sections-layout.service';
import { ImagePreviewService } from '../../core/shell/image-preview.service';
import { ScreenshotService } from '../../core/shell/screenshot.service';
import { ScreenshotCrossWindowService } from '../../core/shell/screenshot-cross-window.service';
import { ChartSelectionService } from '../../core/chart/load/chart-selection.service';
import { CENTER_CHART_TYPE_LABELS } from '../../core/types/center-chart.types';
import { ChartIntervalService } from '../../core/chart/load/chart-interval.service';
import { ChartIntervalCapabilitiesService } from '../../core/chart/load/chart-interval-capabilities.service';
import { DEFAULT_DETAIL_SELECTION } from '../../core/constants/first-load.defaults';
import {
  SCREENSHOT_FROM_DATA_STORAGE_KEY,
  SCREENSHOT_SELECTION_STORAGE_KEY,
} from '../../core/constants/storage-keys';
import {
  TIMEFRAME_OPTIONS,
  chartTimeframeToInterval,
} from '../../core/types/timeframe.types';

export const FULL_CENTER_LABEL = 'All charts from view';

export interface ScreenshotFromDataRequest {
  /** Chart type key, e.g. 'price', 'rsi', 'macd'. */
  chartType: string;
  /**
   * API interval strings (e.g. '1h', '4h', '1d') to export from data.
   * When empty, callers treat this as "use the current chart interval".
   */
  intervals: string[];
}

export interface ScreenshotCaptureRequest {
  sectionIds: string[];
  fullCenter: boolean;
  /**
   * Chart types to export from data (e.g. ['price']). Prefer exportFromDataRequests.
   */
  exportFromDataTypes?: string[];
  /**
   * Per-chart-type selections for from-data exports, including timeframes.
   */
  exportFromDataRequests?: ScreenshotFromDataRequest[];
}

/**
 * Capture/result UI for chart screenshots and zip download.
 */
@Component({
  selector: 'app-screenshot-modal',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent],
  templateUrl: './screenshot-modal.component.html',
  styleUrl: './screenshot-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScreenshotModalComponent {
  readonly isOpen = input.required<boolean>();
  readonly resultView = input<boolean>(false);
  readonly captureInProgress = input<boolean>(false);
  /** When set, show this error in the capture view (e.g. no symbol for from-data). */
  readonly captureError = input<string | null>(null);
  /** When true, show "All charts from view" option (main only). */
  readonly showFullCenter = input<boolean>(true);
  /** Chart types that currently have a section (main); show "(in view)" next to label when provided. */
  readonly inViewChartTypes = input<string[]>([]);
  /** Chart types to show as checkboxes when no sections (popup); e.g. ['price','rsi','macd']. Same labels as main. */
  readonly chartTypesForExport = input<readonly string[]>([]);
  readonly closed = output<void>();
  readonly captureRequest = output<ScreenshotCaptureRequest>();
  readonly captureAgain = output<void>();

  protected readonly layoutService = inject(CenterSectionsLayoutService);
  protected readonly screenshotService = inject(ScreenshotService);
  private readonly screenshotCrossWindow = inject(ScreenshotCrossWindowService);
  private readonly imagePreview = inject(ImagePreviewService);
  private readonly chartSelection = inject(ChartSelectionService);
  private readonly chartInterval = inject(ChartIntervalService);
  private readonly capabilities = inject(ChartIntervalCapabilitiesService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly sections = this.layoutService.sections;

  /** Suffix for in-view items in the selection list (includes current chart timeframe). */
  protected get inViewSuffix(): string {
    const intervalApi = this.chartInterval.apiInterval();
    const opt = TIMEFRAME_OPTIONS.find((o) => o.apiInterval === intervalApi);
    const tf = opt?.label ?? intervalApi;
    return ` (in view, ${tf})`;
  }

  @HostBinding('class.screenshot-modal--capture-view')
  protected get isCaptureViewHostClass(): boolean {
    return this.isOpen() && !this.resultView();
  }

  @HostBinding('class.screenshot-modal--result-view')
  protected get isResultViewHostClass(): boolean {
    return this.isOpen() && this.resultView();
  }

  /** Unified list: main with sections → sections (in view) + export types (from data) + full center; popup → export list (from data) + full center. */
  protected readonly displayItems = computed(() => {
    const exportTypes = this.chartTypesForExport();
    const secs = this.sections();
    const isMain = this.showFullCenter();
    if (isMain && secs.length > 0) {
      const items: {
        id: string;
        label: string;
        isFullCenter: boolean;
        inView: boolean;
        fromData: boolean;
      }[] = secs
        .filter((s) => s.chartType !== 'patternReco')
        .map((s) => ({
          id: s.id,
          label: this.chartTypeLabel(s.chartType),
          isFullCenter: false,
          inView: true,
          fromData: false,
        }));
      // "All charts from view" directly below the in-view list.
      items.push({
        id: 'fullCenter',
        label: FULL_CENTER_LABEL,
        isFullCenter: true,
        inView: false,
        fromData: false,
      });
      for (const t of exportTypes) {
        items.push({
          id: t,
          label: this.chartTypeLabel(t),
          isFullCenter: false,
          inView: false,
          fromData: true,
        });
      }
      return items;
    }
    if (exportTypes.length > 0) {
      const items: {
        id: string;
        label: string;
        isFullCenter: boolean;
        inView: boolean;
        fromData: boolean;
      }[] = exportTypes.map((t) => ({
        id: t,
        label: this.chartTypeLabel(t),
        isFullCenter: false,
        inView: false,
        fromData: true,
      }));
      if (isMain) {
        items.push({
          id: 'fullCenter',
          label: FULL_CENTER_LABEL,
          isFullCenter: true,
          inView: false,
          fromData: false,
        });
      }
      return items;
    }
    return [];
  });

  /** Selected section ids and fullCenter flag (from checkboxes). From-data selections are tracked separately. */
  protected readonly selectedIds = signal<Set<string>>(new Set());

  /** From-data selections: chartType -> list of API interval strings (e.g. '1h', '4h'). */
  protected readonly fromDataIntervals = signal<Record<string, string[]>>({});

  /** Intervals available for from-data export on the active exchange. */
  protected readonly precomputeIntervals = computed(() => {
    const exchangeId =
      this.chartSelection.selection()?.exchangeId ??
      DEFAULT_DETAIL_SELECTION.exchangeId;
    return this.capabilities.precomputeIntervalsFor(exchangeId);
  });

  /** Result view: list of { label, url } for thumbnails. URLs are revoked when leaving result view or on destroy. */
  protected readonly resultImageUrls = signal<{ label: string; url: string }[]>(
    [],
  );

  /** Capture view: stored images as { label, url } when modal is open and not in result view. URLs revoked when view changes or on clear/destroy. */
  protected readonly captureViewImageUrls = signal<
    { label: string; url: string }[]
  >([]);

  /** Pre-built ZIP blob URL for same-gesture <a download> clicks. */
  protected readonly zipDownloadUrl = signal<string | null>(null);
  protected readonly zipDownloadFilename = signal<string>('charts.zip');
  protected readonly zipBuilding = signal(false);

  private objectUrls: string[] = [];
  private captureViewObjectUrls: string[] = [];
  /** Result view: keep URLs for labels that are still in storedImages so we only revoke/create for actual add/remove. */
  private resultUrlByLabel = new Map<string, string>();
  /** Capture view: same for capture view thumbnails. */
  private captureViewUrlByLabel = new Map<string, string>();
  private zipBlobUrl: string | null = null;
  /** True after we've initialized selectedIds once for this modal open; prevents overwriting checkbox state from storage. */
  private captureViewSelectionInitialized = false;

  protected readonly chartTypeLabel = (chartType: string): string =>
    CENTER_CHART_TYPE_LABELS[
      chartType as keyof typeof CENTER_CHART_TYPE_LABELS
    ] ?? chartType;

  /**
   * True if the stored image label indicates a from-data capture (not in-view DOM capture).
   */
  private isFromDataLabel(label: string): boolean {
    if (label === FULL_CENTER_LABEL) return false;
    return /\(from data\)\s*$/i.test(label);
  }

  /**
   * Maps a stored image label to the checkbox id (section id, chart type, or 'fullCenter').
   * "(in view)" labels map to section id when sections exist; "(from data)" and base labels map to chart type.
   */
  private normalizedLabelToId(label: string): string | null {
    if (label === FULL_CENTER_LABEL) return 'fullCenter';
    const isFromData = /\(from data\)\s*$/i.test(label);
    const base = label
      .replace(/\s*\(in view(?:,\s*[^)]+)?\)\s*$/i, '')
      .replace(/\s*\(from data\)\s*$/i, '')
      .replace(/\s*\([^)]+\)\s*$/, '')
      .trim();
    const entry = (
      Object.entries(CENTER_CHART_TYPE_LABELS) as [string, string][]
    ).find(([, lbl]) => lbl === base);
    const chartType = entry ? entry[0] : null;
    if (!chartType) return null;
    if (!isFromData) {
      const secs = this.sections();
      const s = secs.find((x) => x.chartType === chartType);
      if (s) return s.id;
    }
    return chartType;
  }

  private readSelectionFromLocalStorage(): string[] {
    try {
      const raw = localStorage.getItem(SCREENSHOT_SELECTION_STORAGE_KEY);
      const parsed = raw ? (JSON.parse(raw) as unknown) : [];
      return Array.isArray(parsed) && parsed.every((x) => typeof x === 'string')
        ? parsed
        : [];
    } catch {
      return [];
    }
  }

  private writeSelectionToLocalStorage(ids: Set<string>): void {
    try {
      localStorage.setItem(
        SCREENSHOT_SELECTION_STORAGE_KEY,
        JSON.stringify([...ids]),
      );
    } catch {
      // Private mode or quota
    }
  }

  private readFromDataSelectionFromLocalStorage(): Record<string, string[]> {
    try {
      const raw = localStorage.getItem(SCREENSHOT_FROM_DATA_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      if (!parsed || typeof parsed !== 'object') return {};
      const result: Record<string, string[]> = {};
      for (const [key, value] of Object.entries(
        parsed as Record<string, unknown>,
      )) {
        if (key === 'patternReco') continue;
        if (
          typeof key === 'string' &&
          Array.isArray(value) &&
          value.every((v) => typeof v === 'string')
        ) {
          result[key] = value as string[];
        }
      }
      return result;
    } catch {
      return {};
    }
  }

  private writeFromDataSelectionToLocalStorage(
    map: Record<string, string[]>,
  ): void {
    try {
      localStorage.setItem(
        SCREENSHOT_FROM_DATA_STORAGE_KEY,
        JSON.stringify(map),
      );
    } catch {
      // Private mode or quota
    }
  }

  /** Revokes object URLs on destroy; syncs result view effects. */
  constructor() {
    this.destroyRef.onDestroy(() => {
      this.revokeResultUrls();
      this.revokeCaptureViewUrls();
      this.revokeZipUrl();
    });

    effect(() => {
      const showResult = this.resultView() && this.isOpen();
      if (!showResult) {
        this.revokeResultUrls();
        this.revokeZipUrl();
        this.resultImageUrls.set([]);
        return;
      }
      const images = this.screenshotService.storedImages();
      const newLabels = new Set(images.map((img) => img.label));
      for (const [label, url] of [...this.resultUrlByLabel.entries()]) {
        if (!newLabels.has(label)) {
          URL.revokeObjectURL(url);
          this.resultUrlByLabel.delete(label);
        }
      }
      this.objectUrls = [...this.resultUrlByLabel.values()];
      const urls: { label: string; url: string }[] = [];
      for (const img of images) {
        let url = this.resultUrlByLabel.get(img.label);
        if (!url) {
          url = URL.createObjectURL(img.blob);
          this.resultUrlByLabel.set(img.label, url);
          this.objectUrls.push(url);
        }
        urls.push({ label: img.label, url });
      }
      this.resultImageUrls.set(urls);
      if (images.length > 0 && !this.zipDownloadUrl()) {
        this.buildZipIfNeeded();
      } else if (images.length === 0) {
        this.zipBuilding.set(false);
      }
    });

    effect(() => {
      const inCaptureView = this.isOpen() && !this.resultView();
      if (!inCaptureView) {
        this.revokeCaptureViewUrls();
        this.captureViewImageUrls.set([]);
        return;
      }
      const images = this.screenshotService.storedImages();
      if (images.length === 0) {
        this.revokeCaptureViewUrls();
        this.captureViewImageUrls.set([]);
        return;
      }
      const newLabels = new Set(images.map((img) => img.label));
      for (const [label, url] of [...this.captureViewUrlByLabel.entries()]) {
        if (!newLabels.has(label)) {
          URL.revokeObjectURL(url);
          this.captureViewUrlByLabel.delete(label);
        }
      }
      this.captureViewObjectUrls = [...this.captureViewUrlByLabel.values()];
      const urls: { label: string; url: string }[] = [];
      for (const img of images) {
        let url = this.captureViewUrlByLabel.get(img.label);
        if (!url) {
          url = URL.createObjectURL(img.blob);
          this.captureViewUrlByLabel.set(img.label, url);
          this.captureViewObjectUrls.push(url);
        }
        urls.push({ label: img.label, url });
      }
      this.captureViewImageUrls.set(urls);
    });

    effect(() => {
      if (!this.isOpen()) {
        this.captureViewSelectionInitialized = false;
        return;
      }
      if (this.resultView()) return;
      if (this.captureViewSelectionInitialized) return;
      this.captureViewSelectionInitialized = true;
      const stored = this.screenshotService.storedImages();
      const showFullCenter = this.showFullCenter();
      const idsFromStored = new Set<string>();
      for (const img of stored) {
        const id = this.normalizedLabelToId(img.label);
        if (!id) continue;
        if (!this.isFromDataLabel(img.label) || showFullCenter) {
          idsFromStored.add(id);
        }
      }
      const idsFromStorage = this.readSelectionFromLocalStorage();
      this.selectedIds.set(new Set([...idsFromStored, ...idsFromStorage]));
    });

    effect(() => {
      if (!this.isOpen() || this.resultView()) return;
      const n = this.checkedCount();
      this.screenshotService.setScreenshotCheckedCount(n);
    });

    // Restore from-data timeframe selections from localStorage on first open
    // when there is no in-memory selection yet.
    effect(() => {
      if (!this.isOpen() || this.resultView()) return;
      const current = this.fromDataIntervals();
      if (Object.keys(current).length > 0) return;
      const stored = this.readFromDataSelectionFromLocalStorage();
      if (Object.keys(stored).length === 0) return;
      this.fromDataIntervals.set(stored);
    });
  }

  private revokeCaptureViewUrls(): void {
    this.captureViewUrlByLabel.forEach((url) => URL.revokeObjectURL(url));
    this.captureViewUrlByLabel.clear();
    this.captureViewObjectUrls = [];
    this.captureViewImageUrls.set([]);
  }

  private revokeZipUrl(): void {
    if (this.zipBlobUrl) {
      URL.revokeObjectURL(this.zipBlobUrl);
      this.zipBlobUrl = null;
    }
    this.zipDownloadUrl.set(null);
  }

  private revokeResultUrls(): void {
    this.resultUrlByLabel.forEach((url) => URL.revokeObjectURL(url));
    this.resultUrlByLabel.clear();
    this.objectUrls = [];
    this.resultImageUrls.set([]);
  }

  protected toggleItem(id: string): void {
    const wasSelected = this.selectedIds().has(id);
    this.selectedIds.update((set) => {
      const next = new Set(set);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    if (wasSelected) {
      const stored = this.screenshotService.getStoredImages();
      const isPopup = !this.showFullCenter();
      const candidates = stored.filter(
        (img) => this.normalizedLabelToId(img.label) === id,
      );
      const toRemove =
        isPopup && candidates.length > 1
          ? (candidates.find((img) => this.isFromDataLabel(img.label)) ??
            candidates[0])
          : candidates[0];
      if (toRemove) {
        this.screenshotService.removeStoredImageByLabel(toRemove.label);
        this.screenshotCrossWindow.pushToPopup();
      }
    }
    this.writeSelectionToLocalStorage(this.selectedIds());
  }

  private idToLabel(id: string): string | null {
    if (id === 'fullCenter') return FULL_CENTER_LABEL;
    const secs = this.sections();
    const s = secs.find((x) => x.id === id);
    if (s) return this.chartTypeLabel(s.chartType);
    const exportTypes = this.chartTypesForExport();
    if (exportTypes.includes(id)) return this.chartTypeLabel(id);
    return null;
  }

  protected isItemSelected(id: string): boolean {
    return this.selectedIds().has(id);
  }

  protected hasSelection(): boolean {
    if (this.selectedIds().size > 0) return true;
    const fromData = this.fromDataIntervals();
    return Object.values(fromData).some((intervals) => intervals.length > 0);
  }

  protected readonly checkedCount = computed(() => {
    const items = this.displayItems();
    const ids = this.selectedIds();
    const fromData = this.fromDataIntervals();
    let n = 0;
    for (const item of items) {
      if (!item.fromData) {
        if (ids.has(item.id)) n += 1;
      } else {
        n += fromData[item.id]?.length ?? 0;
      }
    }
    return n;
  });

  /** Number of images currently stored in memory. */
  protected readonly storedImagesCount = computed(
    () => this.screenshotService.storedImages().length,
  );

  protected readonly screenshotModalTitle = computed(() => {
    if (this.resultView()) {
      const images = this.storedImagesCount();
      if (images <= 0) return 'Screenshot charts';
      return `Screenshot charts (${images} image${images !== 1 ? 's' : ''})`;
    }
    const checked = this.checkedCount();
    if (checked <= 0) return 'Screenshot charts';
    return `Screenshot charts (${checked} checked)`;
  });

  protected isCurrentTimeframeInterval(interval: string): boolean {
    const tf = this.chartInterval.interval();
    const mapped = chartTimeframeToInterval(tf);
    return mapped === interval;
  }

  protected isFromDataIntervalSelected(
    chartType: string,
    interval: string,
  ): boolean {
    const map = this.fromDataIntervals();
    return map[chartType]?.includes(interval) ?? false;
  }

  protected toggleFromDataInterval(chartType: string, interval: string): void {
    this.fromDataIntervals.update((prev) => {
      const current = prev[chartType] ?? [];
      const exists = current.includes(interval);
      const nextForType = exists
        ? current.filter((i) => i !== interval)
        : [...current, interval].sort();
      const next = {
        ...prev,
        [chartType]: nextForType,
      };
      this.writeFromDataSelectionToLocalStorage(next);
      return next;
    });
  }

  protected readonly intervalLabel = (interval: string): string => {
    const opt = TIMEFRAME_OPTIONS.find((o) => o.apiInterval === interval);
    return opt?.label ?? interval;
  };

  /** Index of the first from-data item in displayItems (for showing "All (from data)" row once). */
  protected readonly firstFromDataIndex = computed(() =>
    this.displayItems().findIndex((i) => i.fromData),
  );

  /** True if every from-data chart type has the given interval selected. */
  protected isAllFromDataIntervalSelected(interval: string): boolean {
    const exportTypes = this.chartTypesForExport();
    if (exportTypes.length === 0) return false;
    const map = this.fromDataIntervals();
    return exportTypes.every(
      (chartType) => map[chartType]?.includes(interval) ?? false,
    );
  }

  /** Toggles the given interval for all from-data chart types (on when any missing, off when all present). */
  protected toggleAllFromDataForInterval(interval: string): void {
    const exportTypes = this.chartTypesForExport();
    if (exportTypes.length === 0) return;
    const selectAll = !this.isAllFromDataIntervalSelected(interval);
    this.fromDataIntervals.update((prev) => {
      const next = { ...prev };
      for (const chartType of exportTypes) {
        const current = next[chartType] ?? [];
        if (selectAll) {
          if (!current.includes(interval)) {
            next[chartType] = [...current, interval].sort();
          }
        } else {
          next[chartType] = current.filter((i) => i !== interval);
        }
      }
      this.writeFromDataSelectionToLocalStorage(next);
      return next;
    });
  }

  protected onCapture(): void {
    if (!this.hasSelection()) return;
    const ids = this.selectedIds();
    const exportTypes = this.chartTypesForExport();
    const secs = this.sections();
    const isMain = this.showFullCenter();
    const nonFull = [...ids].filter((id) => id !== 'fullCenter');
    const fullCenter = ids.has('fullCenter');
    const sectionIdSet = new Set(secs.map((s) => s.id));
    const sectionIds = nonFull.filter((id) => sectionIdSet.has(id));
    const fromDataMap = this.fromDataIntervals();
    const exportFromDataRequests: ScreenshotFromDataRequest[] = Object.entries(
      fromDataMap,
    )
      .map(([chartType, intervals]) => ({
        chartType,
        intervals,
      }))
      .filter((req) => req.intervals.length > 0);
    const exportFromDataTypes = exportFromDataRequests.map(
      (req) => req.chartType,
    );
    if (isMain && secs.length > 0) {
      this.captureRequest.emit({
        sectionIds,
        fullCenter,
        exportFromDataTypes:
          exportFromDataTypes.length > 0 ? exportFromDataTypes : undefined,
        exportFromDataRequests:
          exportFromDataRequests.length > 0
            ? exportFromDataRequests
            : undefined,
      });
    } else if (exportTypes.length > 0) {
      this.captureRequest.emit({
        sectionIds: [],
        fullCenter,
        exportFromDataTypes:
          exportFromDataTypes.length > 0 ? exportFromDataTypes : undefined,
        exportFromDataRequests:
          exportFromDataRequests.length > 0
            ? exportFromDataRequests
            : undefined,
      });
    } else {
      this.captureRequest.emit({
        sectionIds: nonFull,
        fullCenter,
      });
    }
  }

  protected onModalClose(): void {
    this.closed.emit();
  }

  protected onCaptureAgain(): void {
    this.captureAgain.emit();
  }

  /** Called from Clear link (click/keydown) so handler always runs. */
  protected onClearClick(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.onClearStored();
  }

  /** Called from Download link when zip not ready (click/keydown); prevents default and retries build. */
  protected onDownloadZipClick(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    if (this.zipDownloadUrl()) return;
    this.buildZipIfNeeded();
  }

  /** Builds zip from stored images and sets zipDownloadUrl when done (used by effect and retry). */
  private buildZipIfNeeded(): void {
    const images = this.screenshotService.getStoredImages();
    if (images.length === 0) return;
    if (this.zipBuilding()) return;
    this.zipBuilding.set(true);
    this.cdr.markForCheck();
    this.screenshotService
      .buildZip(images)
      .then((blob) => {
        this.revokeZipUrl();
        const url = URL.createObjectURL(blob);
        this.zipBlobUrl = url;
        this.zipDownloadUrl.set(url);
        this.zipDownloadFilename.set(this.getZipFilename());
        this.zipBuilding.set(false);
        this.cdr.markForCheck();
      })
      .catch((err) => {
        console.error('[screenshot-modal] buildZip failed', err);
        this.zipBuilding.set(false);
        this.cdr.markForCheck();
      });
  }

  protected removeStoredImage(label: string): void {
    this.screenshotService.removeStoredImageByLabel(label);
    this.screenshotCrossWindow.pushToPopup();
    this.cdr.markForCheck();
  }

  protected onClearStored(): void {
    this.screenshotService.setStoredImages([]);
    this.screenshotCrossWindow.pushToPopup();
    this.revokeZipUrl();
    this.revokeResultUrls();
    this.revokeCaptureViewUrls();
    this.resultImageUrls.set([]);
    this.zipDownloadUrl.set(null);
    this.cdr.markForCheck();
  }

  protected getZipFilename(): string {
    const sel = this.chartSelection.selection();
    const date = new Date();
    const dateStr = date.toISOString().slice(0, 10);
    if (sel?.symbol) {
      const safe = sel.symbol.replace(/[^\w.-]/g, '_').slice(0, 40);
      return `charts-${safe}-${dateStr}.zip`;
    }
    const ts = date.getTime();
    return `charts-${ts}.zip`;
  }

  protected openPreview(
    item: { url: string; label: string },
    list: { url: string; label: string }[],
  ): void {
    this.imagePreview.open(item, list);
  }
}
