// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Module } from '@nestjs/common';
import { TradingPlansController } from './trading-plans.controller';
import { TradingPlansService } from './trading-plans.service';

/** TradingPlansModule — public API. */
@Module({
  controllers: [TradingPlansController],
  providers: [TradingPlansService],
})
export class TradingPlansModule {}
