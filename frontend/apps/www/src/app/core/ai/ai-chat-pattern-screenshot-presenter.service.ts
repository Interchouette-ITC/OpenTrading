// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DestroyRef, inject, Injectable } from '@angular/core';
import { DomSanitizer, type SafeResourceUrl } from '@angular/platform-browser';
import type {
  ConversationMessage,
  PatternScreenshotPayload,
} from './conversation.service';
import { ImagePreviewService } from '../shell/image-preview.service';
import {
  patternScreenshotDownloadFilename,
  resolvePatternScreenshotMimeType,
  type PatternScreenshotDownloadContext,
  type PatternScreenshotArtifactKind,
} from '../pattern/pattern-screenshot-payload.util';
import {
  hybridSvgDataUrlToBlobUrl,
  parseHybridSvgDocumentSize,
  revokeHybridSvgBlobUrlCache,
} from '../pattern/pattern-hybrid-svg.util';
import {
  patternScreenshotAspectRatio,
  patternScreenshotDisplaySrc,
} from '../pattern/pattern-screenshot-display.util';

/** Caches hybrid SVG blob URLs and exposes pattern screenshot preview helpers. */
@Injectable({
  providedIn: 'root',
})
export class AiChatPatternScreenshotPresenterService {
  private readonly sanitizer = inject(DomSanitizer);
  private readonly imagePreview = inject(ImagePreviewService);
  private readonly destroyRef = inject(DestroyRef);

  private readonly richBlobUrlCache = new Map<string, string>();
  private readonly richDisplaySrcCache = new Map<string, SafeResourceUrl>();
  private readonly svgAspectRatioCache = new Map<string, string>();

  /** Constructs the instance. */
  constructor() {
    this.destroyRef.onDestroy(() => {
      this.revokeCaches();
    });
  }

  /** Revoke caches. */
  revokeCaches(): void {
    revokeHybridSvgBlobUrlCache(this.richBlobUrlCache);
    this.richDisplaySrcCache.clear();
    this.svgAspectRatioCache.clear();
  }

  /** Carousel items. */
  carouselItems(
    live?: PatternScreenshotPayload | null,
    rich?: PatternScreenshotPayload | null,
    ai?: PatternScreenshotPayload | null,
  ): PatternScreenshotPayload[] {
    const items: PatternScreenshotPayload[] = [];
    if (live) {
      items.push(live);
    }
    if (ai) {
      items.push(ai);
    } else if (rich) {
      items.push(rich);
    }
    return items;
  }

  /** Download context. */
  downloadContext(options?: {
    pattern?: PatternScreenshotDownloadContext['pattern'];
    symbol?: string;
    capturedAt?: Date | string;
    kind?: PatternScreenshotArtifactKind;
  }): PatternScreenshotDownloadContext {
    const capturedAt = options?.capturedAt
      ? typeof options.capturedAt === 'string'
        ? new Date(options.capturedAt)
        : options.capturedAt
      : new Date();
    return {
      pattern: options?.pattern,
      symbol: options?.symbol,
      capturedAt,
      kind: options?.kind,
    };
  }

  /** Download context from message. */
  downloadContextFromMessage(
    msg: ConversationMessage,
    symbol?: string,
  ): PatternScreenshotDownloadContext {
    return this.downloadContext({
      pattern: msg.pattern?.patterns?.[0],
      symbol,
    });
  }

  /** Live display src. */
  liveDisplaySrc(payload: PatternScreenshotPayload): string {
    return patternScreenshotDisplaySrc(payload);
  }

  /** Rich display src. */
  richDisplaySrc(payload: PatternScreenshotPayload): SafeResourceUrl {
    if (payload.displaySrc) {
      const cached = this.richDisplaySrcCache.get(payload.displaySrc);
      if (cached) {
        return cached;
      }
      const safe = this.sanitizer.bypassSecurityTrustResourceUrl(
        payload.displaySrc,
      );
      this.richDisplaySrcCache.set(payload.displaySrc, safe);
      return safe;
    }
    if (payload.displayUrl) {
      const cached = this.richDisplaySrcCache.get(payload.displayUrl);
      if (cached) {
        return cached;
      }
      const safe = this.sanitizer.bypassSecurityTrustResourceUrl(
        payload.displayUrl,
      );
      this.richDisplaySrcCache.set(payload.displayUrl, safe);
      return safe;
    }
    const cached = this.richDisplaySrcCache.get(payload.dataUrl);
    if (cached) {
      return cached;
    }
    const displayUrl = hybridSvgDataUrlToBlobUrl(
      payload.dataUrl,
      this.richBlobUrlCache,
    );
    const safe = this.sanitizer.bypassSecurityTrustResourceUrl(displayUrl);
    this.richDisplaySrcCache.set(payload.dataUrl, safe);
    return safe;
  }

  /** Svg aspect ratio. */
  svgAspectRatio(payload: PatternScreenshotPayload): string | null {
    const stored = patternScreenshotAspectRatio(payload);
    if (stored) {
      return stored;
    }
    const cacheKey = payload.displayUrl ?? payload.dataUrl;
    const cached = this.svgAspectRatioCache.get(cacheKey);
    if (cached) {
      return cached;
    }
    if (!payload.dataUrl.startsWith('data:image/svg+xml')) {
      return null;
    }
    const size = parseHybridSvgDocumentSize(payload.dataUrl);
    if (!size) {
      return null;
    }
    const ratio = `${size.width} / ${size.height}`;
    this.svgAspectRatioCache.set(cacheKey, ratio);
    return ratio;
  }

  /** Opens preview. */
  openPreview(
    shot: PatternScreenshotPayload,
    carousel?: PatternScreenshotPayload[],
    downloadContext?: PatternScreenshotDownloadContext,
  ): void {
    const carouselPayloads = carousel ?? [shot];
    const startIndex = carouselPayloads.findIndex(
      (entry) =>
        (entry.displayUrl ?? entry.dataUrl) ===
          (shot.displayUrl ?? shot.dataUrl) && entry.label === shot.label,
    );
    const toPreviewItem = (entry: PatternScreenshotPayload) => {
      const isSvg = resolvePatternScreenshotMimeType(entry) === 'image/svg+xml';
      const kind: PatternScreenshotArtifactKind = isSvg ? 'rich' : 'live';
      const displayUrl = isSvg
        ? (entry.displayUrl ??
          hybridSvgDataUrlToBlobUrl(entry.dataUrl, this.richBlobUrlCache))
        : patternScreenshotDisplaySrc(entry);
      return {
        url: displayUrl,
        label: entry.label,
        downloadDataUrl: entry.dataUrl.length > 0 ? entry.dataUrl : displayUrl,
        downloadFilename: patternScreenshotDownloadFilename(entry, {
          ...downloadContext,
          kind: downloadContext?.kind ?? kind,
        }),
      };
    };
    const list = carouselPayloads.map(toPreviewItem);
    this.imagePreview.open(toPreviewItem(shot), list, {
      variant: 'fullscreen',
      startIndex: startIndex >= 0 ? startIndex : 0,
    });
  }
}
