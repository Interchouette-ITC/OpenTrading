// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';

export interface ImagePreviewItem {
  url: string;
  label: string;
  /** When set, enables download with the correct file extension. */
  downloadFilename?: string;
  /** Original data URL used for download (same as url for PNG). */
  downloadDataUrl?: string;
}

export type ImagePreviewVariant = 'default' | 'fullscreen';

/** Root-level image preview modal state. */
@Injectable({
  providedIn: 'root',
})
export class ImagePreviewService {
  readonly isOpen = signal(false);
  readonly images = signal<ImagePreviewItem[]>([]);
  readonly currentIndex = signal(0);
  readonly variant = signal<ImagePreviewVariant>('default');

  /** Shows the preview modal for `item` within `list`. */
  open(
    item: ImagePreviewItem,
    list: ImagePreviewItem[],
    options?: { variant?: ImagePreviewVariant; startIndex?: number },
  ): void {
    const copy = [...list];
    this.images.set(copy);
    let idx = options?.startIndex;
    if (idx == null) {
      const itemKey = item.downloadDataUrl ?? item.url;
      idx = copy.findIndex((entry) => {
        const entryKey = entry.downloadDataUrl ?? entry.url;
        return entryKey === itemKey && entry.label === item.label;
      });
    }
    this.currentIndex.set(idx >= 0 ? idx : 0);
    this.variant.set(options?.variant ?? 'default');
    this.isOpen.set(true);
  }

  /** Hides the preview and clears image state. */
  close(): void {
    this.isOpen.set(false);
    this.images.set([]);
    this.currentIndex.set(0);
    this.variant.set('default');
  }

  /** Sets current index. */
  setCurrentIndex(i: number): void {
    const list = this.images();
    const safe = Math.max(0, Math.min(i, list.length - 1));
    this.currentIndex.set(safe);
  }
}
