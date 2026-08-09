// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RustBackendConfigModule } from '../config/rust-backend-config.module';
import { HealthModule } from '../health/health.module';
import { MarketsModule } from '../markets/markets.module';
import { WatchlistModule } from '../watchlist/watchlist.module';
import { ConversationsModule } from '../conversations/conversations.module';
import { TradingPlansModule } from '../trading-plans/trading-plans.module';
import { RecognizedPatternsModule } from '../recognized-patterns/recognized-patterns.module';
import { AlertsModule } from '../alerts/alerts.module';
import { SessionModule } from '../session/session.module';
import { AssetIconsModule } from '../asset-icons/asset-icons.module';

/** AppModule — public API. */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    SessionModule,
    RustBackendConfigModule,
    HealthModule,
    AssetIconsModule,
    MarketsModule,
    WatchlistModule,
    ConversationsModule,
    TradingPlansModule,
    RecognizedPatternsModule,
    AlertsModule,
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
