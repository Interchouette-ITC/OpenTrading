// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  computed,
  DestroyRef,
  inject,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { CssVarsDirective } from '../../core/directives/css-vars.directive';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { ModalComponent } from '../modal/modal.component';
import { WheelCaptureDirective } from './wheel-capture.directive';
import { ImagePreviewService } from '../../core/shell/image-preview.service';
import { triggerDataUrlDownload } from '../../core/pattern/pattern-download.util';
import {
  hybridSvgDataUrlToBlobUrl,
  parseHybridSvgDocumentSize,
  revokeHybridSvgBlobUrlCache,
} from '../../core/pattern/pattern-hybrid-svg.util';

export type { ImagePreviewItem } from '../../core/shell/image-preview.service';

const WHEEL_NAV_DEBOUNCE_MS = 450;

/** ImagePreviewModalComponent — public API. */
@Component({
  selector: 'app-image-preview-modal',
  standalone: true,
  imports: [CommonModule, ModalComponent, WheelCaptureDirective, CssVarsDirective],
  templateUrl: './image-preview-modal.component.html',
  styleUrl: './image-preview-modal.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ImagePreviewModalComponent {
  readonly closed = output<void>();

  protected readonly service = inject(ImagePreviewService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);

  readonly isOpen = this.service.isOpen;
  private readonly hybridSvgBlobUrlCache = new Map<string, string>();
  private readonly displaySrcCache = new Map<string, SafeResourceUrl>();
  private lastWheelNavAt = 0;

  private readonly docKeyHandler = (e: KeyboardEvent): void =>
    this.onDocumentKey(e);

  readonly displayItem = computed(() => {
    const list = this.service.images();
    if (list.length === 0) {
      return {
        url: '' as SafeResourceUrl | string,
        label: '',
        downloadFilename: undefined,
        downloadDataUrl: undefined,
        svgAspectRatio: null as string | null,
      };
    }
    const idx = this.service.currentIndex();
    const safe = Math.max(0, Math.min(idx, list.length - 1));
    const item = list[safe];
    const downloadDataUrl = item?.downloadDataUrl ?? item?.url ?? '';
    const displayUrl = item?.url ?? '';
    const svgAspectRatio = downloadDataUrl.startsWith('data:image/svg+xml')
      ? this.hybridSvgAspectRatio(downloadDataUrl)
      : null;
    return {
      url: this.displaySrcForItem(displayUrl, downloadDataUrl),
      label: item?.label ?? '',
      downloadFilename: item?.downloadFilename,
      downloadDataUrl,
      svgAspectRatio,
    };
  });

  readonly isCarousel = computed(
    () => this.service.isOpen() && this.service.images().length > 1,
  );

  readonly carouselPosition = computed(() => {
    const list = this.service.images();
    if (list.length <= 1) {
      return '';
    }
    return `${this.service.currentIndex() + 1} / ${list.length}`;
  });

  readonly canGoPrev = computed(
    () => this.service.isOpen() && this.service.currentIndex() > 0,
  );

  readonly canGoNext = computed(() => {
    const list = this.service.images();
    return (
      this.service.isOpen() &&
      list.length > 1 &&
      this.service.currentIndex() < list.length - 1
    );
  });

  readonly canDownload = computed(() => {
    const item = this.displayItem();
    return (
      (item.downloadFilename?.trim().length ?? 0) > 0 &&
      (item.downloadDataUrl?.length ?? 0) > 0
    );
  });

  /** Constructs the instance. */
  constructor() {
    document.addEventListener('keydown', this.docKeyHandler, true);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener('keydown', this.docKeyHandler, true);
      revokeHybridSvgBlobUrlCache(this.hybridSvgBlobUrlCache);
      this.displaySrcCache.clear();
    });
  }

  /** Handles close. */
  onClose(): void {
    this.service.close();
    this.closed.emit();
  }

  protected goPrev(event: Event): void {
    event.stopPropagation();
    this.advanceIndex(-1);
  }

  protected goNext(event: Event): void {
    event.stopPropagation();
    this.advanceIndex(1);
  }

  protected downloadCurrent(event: Event): void {
    event.stopPropagation();
    const item = this.displayItem();
    const filename = item.downloadFilename?.trim();
    const dataUrl = item.downloadDataUrl;
    if (!filename || !dataUrl) {
      return;
    }
    triggerDataUrlDownload(dataUrl, filename);
  }

  private advanceIndex(direction: 1 | -1): void {
    const list = this.service.images();
    if (list.length <= 1) return;
    const idx = this.service.currentIndex();
    if (direction > 0 && idx >= list.length - 1) return;
    if (direction < 0 && idx <= 0) return;
    const next = direction > 0 ? idx + 1 : idx - 1;
    this.service.setCurrentIndex(next);
    this.cdr.markForCheck();
  }

  private onDocumentKey(event: KeyboardEvent): void {
    if (!this.service.isOpen() || this.service.images().length <= 1) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.advanceIndex(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.advanceIndex(1);
    }
  }

  /** Handles wheel. */
  onWheel(event: WheelEvent): void {
    if (!this.service.isOpen() || this.service.images().length <= 1) return;
    const now = Date.now();
    if (now - this.lastWheelNavAt < WHEEL_NAV_DEBOUNCE_MS) {
      return;
    }
    this.lastWheelNavAt = now;
    this.advanceIndex(event.deltaY > 0 ? 1 : -1);
  }

  private displaySrcForItem(
    displayUrl: string,
    downloadDataUrl: string,
  ): SafeResourceUrl {
    const cacheKey = `${displayUrl}\0${downloadDataUrl}`;
    const cached = this.displaySrcCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    let resourceUrl = displayUrl;
    if (displayUrl.startsWith('data:image/svg+xml')) {
      resourceUrl = hybridSvgDataUrlToBlobUrl(
        displayUrl,
        this.hybridSvgBlobUrlCache,
      );
    } else if (
      displayUrl.startsWith('blob:') &&
      downloadDataUrl.startsWith('data:image/svg+xml')
    ) {
      resourceUrl = displayUrl;
    }
    const safe = this.sanitizer.bypassSecurityTrustResourceUrl(resourceUrl);
    this.displaySrcCache.set(cacheKey, safe);
    return safe;
  }

  private hybridSvgAspectRatio(dataUrl: string): string | null {
    const size = parseHybridSvgDocumentSize(dataUrl);
    if (!size) {
      return null;
    }
    return `${size.width} / ${size.height}`;
  }
}
