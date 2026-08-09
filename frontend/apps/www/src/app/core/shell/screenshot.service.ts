// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, signal } from '@angular/core';
import { zipSync } from 'fflate';
import type { ChartViewport } from '../types/chart-viewport.types';
import { delayMs, CAPTURE_DELAY_MS } from './delay.util';

/** Whether the screenshot was captured from the visible DOM or exported from data. */
export type ScreenshotOrigin = 'in view' | 'from data';

export interface ScreenshotImage {
  label: string;
  blob: Blob;
  origin: ScreenshotOrigin;
  /** Timeframe at capture (display label, e.g. "4h", "1d"). Not the internal toolbar value. */
  timeframe?: string;
  /** Symbol at capture (e.g. "BTCUSDT"). */
  symbol?: string;
  /** Exchange id at capture (e.g. 1, 2, 3). */
  exchange_id?: number;
  /** Center chart type at capture (e.g. price, rsi, patternReco) when known. */
  chartType?: string;
  /** Visible window at capture; set for pattern reco sends. */
  chartViewport?: ChartViewport;
}

const SECTION_SELECTOR_PREFIX =
  '.center-sections [data-screenshot-section-id="';
const CENTER_SELECTOR = '.layout__area--center';

/**
 * Captures chart canvases only (no DOM/CSS). Each center section has one lightweight-charts
 * canvas; we export it directly so color-mix() and other CSS never get parsed.
 */
@Injectable({
  providedIn: 'root',
})
export class ScreenshotService {
  private stored: ScreenshotImage[] = [];
  /** Reactive list; updates when setStoredImages is called. */
  readonly storedImages = signal<ScreenshotImage[]>([]);
  /** Bumped on each setStoredImages call; used to detect re-captures with identical labels. */
  readonly storedImagesRevision = signal(0);
  /** Number of chart sources currently selected for capture in the screenshot modal; updated by the modal. */
  readonly screenshotCheckedCount = signal<number>(0);

  /**
   * Captures the chart canvas(es) inside the element. If one canvas, returns its image;
   * if multiple, composites them at their layout positions into one image.
   */
  async captureElement(element: HTMLElement): Promise<Blob> {
    await delayMs(CAPTURE_DELAY_MS);
    const canvases = Array.from(
      element.querySelectorAll<HTMLCanvasElement>('canvas'),
    );
    if (canvases.length === 0) {
      throw new Error('No chart canvas found in this section');
    }
    if (canvases.length === 1) {
      return this.canvasToBlob(canvases[0]);
    }
    return this.compositeCanvases(element, canvases);
  }

  /** Composites multiple canvases at their positions inside the container into one PNG. */
  private compositeCanvases(
    container: HTMLElement,
    canvases: HTMLCanvasElement[],
  ): Promise<Blob> {
    const containerRect = container.getBoundingClientRect();
    const width = Math.round(containerRect.width);
    const height = Math.round(containerRect.height);
    if (width <= 0 || height <= 0) {
      throw new Error('Container has no size');
    }
    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const ctx = off.getContext('2d', { willReadFrequently: false });
    if (!ctx) {
      throw new Error('Could not get 2d context');
    }
    for (const canvas of canvases) {
      const rect = canvas.getBoundingClientRect();
      const dx = rect.left - containerRect.left;
      const dy = rect.top - containerRect.top;
      const dw = rect.width;
      const dh = rect.height;
      if (dw <= 0 || dh <= 0) continue;
      ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, dx, dy, dw, dh);
    }
    return this.canvasToBlob(off);
  }

  /** Captures the main center area by compositing all section chart canvases. */
  async captureFullCenter(): Promise<Blob> {
    const el = document.querySelector(CENTER_SELECTOR);
    if (!(el instanceof HTMLElement)) {
      throw new Error('Center area not found');
    }
    return this.captureElement(el);
  }

  /** Returns stored images. */
  getStoredImages(): ScreenshotImage[] {
    return [...this.stored];
  }

  /** Sets stored images. */
  setStoredImages(images: ScreenshotImage[]): void {
    this.stored = images.map((i) => ({
      label: i.label,
      blob: i.blob,
      origin: i.origin,
      timeframe: i.timeframe,
      symbol: i.symbol,
      exchange_id: i.exchange_id,
      chartType: i.chartType,
    }));
    this.storedImages.set([...this.stored]);
    this.storedImagesRevision.update((n) => n + 1);
  }

  /** Updates the count of checked items in the screenshot modal (for use in modal title and topbar label). */
  setScreenshotCheckedCount(count: number): void {
    this.screenshotCheckedCount.set(count);
  }

  /** Removes the stored image with the given label. No-op if not found. */
  removeStoredImageByLabel(label: string): void {
    const kept = this.stored.filter((i) => i.label !== label);
    if (kept.length !== this.stored.length) {
      this.stored = kept;
      this.storedImages.set([...this.stored]);
    }
  }

  /** Builds a sanitized PNG filename from a screenshot label. */
  buildPngFilename(label: string): string {
    const base = this.sanitizeFilename(label) || 'image';
    return `${base}.png`;
  }

  /** Builds zip. */
  async buildZip(images: ScreenshotImage[]): Promise<Blob> {
    const files: Record<string, Uint8Array> = Object.create(null);
    const used = new Set<string>();
    for (const img of images) {
      const base = this.sanitizeFilename(img.label) || 'image';
      let name = `${base}.png`;
      let n = 0;
      while (used.has(name)) {
        n += 1;
        name = `${base}-${n}.png`;
      }
      used.add(name);
      files[name] = new Uint8Array(await img.blob.arrayBuffer());
    }
    const archive = zipSync(files, { level: 0 });
    return new Blob([archive], { type: 'application/zip' });
  }

  /** Returns section element. */
  getSectionElement(sectionId: string): HTMLElement | null {
    const el = document.querySelector(
      `${SECTION_SELECTOR_PREFIX}${sectionId}"]`,
    );
    return el instanceof HTMLElement ? el : null;
  }

  private canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
    return new Promise((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('toBlob failed'))),
        'image/png',
        1,
      );
    });
  }

  private sanitizeFilename(label: string): string {
    return (
      label
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .slice(0, 80)
        .trim() || 'image'
    );
  }
}
