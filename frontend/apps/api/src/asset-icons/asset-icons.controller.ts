// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Controller, Get, Header, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { Public } from '../session/public.decorator';
import { AssetIconsService } from './asset-icons.service';

/** Serves asset icons via Nest so the browser uses a first-party URL. */
@ApiTags('Asset icons')
@Controller('asset-icons')
@Public()
export class AssetIconsController {
  /** Constructs the instance. */
  constructor(private readonly assetIcons: AssetIconsService) {}

  /** Proxies the CoinGecko icon for a base asset symbol (e.g. XMR). */
  @Get(':base')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({
    summary: 'Asset icon by base symbol',
    description:
      'Resolves and fetches the icon server-side; browser URL has no third-party host.',
  })
  @ApiParam({ name: 'base', description: 'Base asset symbol (e.g. XMR)' })
  @ApiResponse({ status: 200, description: 'Image bytes' })
  @ApiResponse({ status: 400, description: 'Invalid base' })
  @ApiResponse({ status: 404, description: 'Icon unavailable' })
  async byBase(
    @Param('base') base: string,
    @Res() res: Response,
  ): Promise<void> {
    const { body, contentType } = await this.assetIcons.fetchByBase(base);
    res.type(contentType);
    res.send(body);
  }
}
