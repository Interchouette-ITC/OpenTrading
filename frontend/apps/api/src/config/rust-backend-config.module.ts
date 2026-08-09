// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Global, Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { RestConfigService } from './rest-config.service';
import { RustBackendConfigService } from './rust-backend-config.service';
import { RestWatchlistService } from '../rest/rest-watchlist.service';
import { RestTradingPlansService } from '../rest/rest-trading-plans.service';
import { RestRecognizedPatternsService } from '../rest/rest-recognized-patterns.service';
import { RestConversationsService } from '../rest/rest-conversations.service';
import { RestAlertsService } from '../rest/rest-alerts.service';
import { MarketsModule } from '../markets/markets.module';

/** RustBackendConfigModule — public API. */
@Global()
@Module({
  imports: [HttpModule, MarketsModule],
  providers: [
    RustBackendConfigService,
    RestConfigService,
    RestWatchlistService,
    RestTradingPlansService,
    RestRecognizedPatternsService,
    RestConversationsService,
    RestAlertsService,
  ],
  exports: [
    RustBackendConfigService,
    RestConfigService,
    RestWatchlistService,
    RestTradingPlansService,
    RestRecognizedPatternsService,
    RestConversationsService,
    RestAlertsService,
  ],
})
export class RustBackendConfigModule {}
