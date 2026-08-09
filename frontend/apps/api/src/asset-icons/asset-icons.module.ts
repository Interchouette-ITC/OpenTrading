// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';
import { RustBackendConfigModule } from '../config/rust-backend-config.module';
import { AssetIconsController } from './asset-icons.controller';
import { AssetIconsService } from './asset-icons.service';

/** Proxies asset icons so browsers load them same-origin without tracker URLs. */
@Module({
  imports: [HttpModule, RustBackendConfigModule],
  controllers: [AssetIconsController],
  providers: [AssetIconsService],
})
export class AssetIconsModule {}
