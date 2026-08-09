// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { HttpService } from '@nestjs/axios';
import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { firstValueFrom } from 'rxjs';
import { RustBackendConfigService } from '../config/rust-backend-config.service';

const ALLOWED_HOSTS = new Set([
  'assets.coingecko.com',
  'coin-images.coingecko.com',
]);

const MIN_SEARCH_LEN = 3;

interface MarketHit {
  base?: string;
  symbol?: string;
  base_image_url?: string | null;
}

/** Fetches CoinGecko icons server-side for same-origin browser display. */
@Injectable()
export class AssetIconsService {
  private readonly logger = new Logger(AssetIconsService.name);
  private readonly memory = new Map<
    string,
    { body: Buffer; contentType: string }
  >();
  private readonly baseUrl: string;

  /** Constructs the instance. */
  constructor(
    private readonly http: HttpService,
    rustConfig: RustBackendConfigService,
  ) {
    this.baseUrl = rustConfig.getBaseUrl();
  }

  /** Resolves a base symbol to icon bytes (cached in-memory). */
  async fetchByBase(base: string): Promise<{
    body: Buffer;
    contentType: string;
  }> {
    const key = base.trim().toUpperCase();
    if (!key || key.length > 32 || !/^[A-Z0-9]+$/.test(key)) {
      throw new BadRequestException('base is invalid');
    }
    const cached = this.memory.get(key);
    if (cached) {
      return cached;
    }
    const remote = await this.resolveRemoteUrl(key);
    const icon = await this.fetchRemote(remote);
    this.memory.set(key, icon);
    return icon;
  }

  private async resolveRemoteUrl(base: string): Promise<string> {
    if (base.length >= MIN_SEARCH_LEN) {
      const hits = await this.getHits('/markets/search', {
        q: base,
        market_type: 'spot',
        limit: '8',
      });
      const url = this.pickImageUrl(base, hits);
      if (url) {
        return this.normalizeAllowedUrl(url);
      }
    }
    const hits = await this.getHits('/markets/browse', {
      quote: 'USDT',
      q: base,
      market_type: 'spot',
      limit: '12',
    });
    const url = this.pickImageUrl(base, hits);
    if (!url) {
      throw new NotFoundException('Asset icon unavailable');
    }
    return this.normalizeAllowedUrl(url);
  }

  private async getHits(
    path: string,
    params: Record<string, string>,
  ): Promise<MarketHit[]> {
    try {
      const res = await firstValueFrom(
        this.http.get<MarketHit[]>(`${this.baseUrl}${path}`, {
          params,
          timeout: 5000,
          proxy: false,
        }),
      );
      return res.data ?? [];
    } catch (err) {
      this.logger.warn(`Asset icon resolve failed (${path}): ${String(err)}`);
      return [];
    }
  }

  private pickImageUrl(base: string, hits: MarketHit[]): string | null {
    for (const hit of hits) {
      const hitBase = (hit.base || '').trim().toUpperCase();
      const sym = (hit.symbol || '').trim().toUpperCase();
      if (hitBase !== base && !sym.startsWith(base)) {
        continue;
      }
      const url = hit.base_image_url?.trim();
      if (url) {
        return url;
      }
    }
    return null;
  }

  private async fetchRemote(url: string): Promise<{
    body: Buffer;
    contentType: string;
  }> {
    try {
      const response = await firstValueFrom(
        this.http.get<ArrayBuffer>(url, {
          responseType: 'arraybuffer',
          proxy: false,
          timeout: 10_000,
          headers: { 'User-Agent': 'OpenTrading/1.0' },
          validateStatus: (status) => status >= 200 && status < 300,
        }),
      );
      const contentType =
        (response.headers['content-type'] as string | undefined)?.split(
          ';',
        )[0] || 'image/png';
      return {
        body: Buffer.from(response.data),
        contentType,
      };
    } catch (err) {
      this.logger.warn(`Asset icon fetch failed for ${url}: ${String(err)}`);
      throw new NotFoundException('Asset icon unavailable');
    }
  }

  private normalizeAllowedUrl(rawUrl: string): string {
    const trimmed = (rawUrl || '').trim();
    if (!trimmed) {
      throw new BadRequestException('url is required');
    }
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new BadRequestException('url is invalid');
    }
    if (parsed.protocol !== 'https:') {
      throw new BadRequestException('url must be https');
    }
    if (!ALLOWED_HOSTS.has(parsed.hostname)) {
      throw new BadRequestException('url host not allowed');
    }
    parsed.search = '';
    if (parsed.pathname.includes('/large/')) {
      parsed.pathname = parsed.pathname.replace('/large/', '/small/');
    }
    if (parsed.hostname === 'coin-images.coingecko.com') {
      parsed.hostname = 'assets.coingecko.com';
    }
    return parsed.toString();
  }
}
