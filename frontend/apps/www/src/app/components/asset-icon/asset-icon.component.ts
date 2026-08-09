// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { AssetImageCacheService } from '../../core/market/asset-image-cache.service';
import { toDisplayAssetImageUrl } from '../../core/market/coingecko-image-url.util';

/** AssetIconComponent — public API. */
@Component({
  selector: 'app-asset-icon',
  imports: [CommonModule],
  templateUrl: './asset-icon.component.html',
  styleUrl: './asset-icon.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'asset-icon-host',
    '[class.asset-icon-host--empty]': '!visible()',
  },
})
export class AssetIconComponent {
  readonly imageUrl = input<string | null | undefined>(null);
  /** Base asset symbol resolved via AssetImageCacheService when imageUrl is unset. */
  readonly cacheBase = input<string | null | undefined>(null);
  readonly symbol = input('');
  readonly size = input<'sm' | 'md'>('md');
  /** When false and no image URL, renders nothing (no letter badge). */
  readonly letterFallback = input(true);

  private readonly assetImageCache = inject(AssetImageCacheService);

  protected readonly failed = signal(false);

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      this.resolvedUrl();
      this.failed.set(false);
    });
    effect(() => {
      const base = this.iconBase();
      if (base) {
        this.assetImageCache.ensure(base);
      }
    });
  }

  protected readonly visible = computed(() => {
    const url = this.resolvedUrl();
    if (url && !this.failed()) {
      return true;
    }
    return this.letterFallback();
  });

  protected readonly letter = computed(() => {
    const sym = (this.symbol() || this.iconBase() || '').trim().toUpperCase();
    return sym.charAt(0) || '?';
  });

  protected readonly src = computed(() => {
    if (this.failed()) return null;
    return this.resolvedUrl();
  });

  private readonly iconBase = computed((): string => {
    const fromCache = this.cacheBase()?.trim().toUpperCase() || '';
    if (fromCache) return fromCache;
    const fromSymbol = this.symbol()?.trim().toUpperCase() || '';
    return fromSymbol;
  });

  private readonly resolvedUrl = computed((): string | null => {
    const base = this.iconBase();
    if (base) {
      this.assetImageCache.updates();
      return toDisplayAssetImageUrl(
        this.imageUrl() ?? this.assetImageCache.getUrl(base),
        base,
      );
    }
    return toDisplayAssetImageUrl(this.imageUrl());
  });

  protected onError(): void {
    this.failed.set(true);
  }
}
