// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

/** HealthModule — public API. */
@Module({
  controllers: [HealthController],
})
export class HealthModule {}
