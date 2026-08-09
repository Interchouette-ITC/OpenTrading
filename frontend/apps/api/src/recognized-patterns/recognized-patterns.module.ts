// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Module } from '@nestjs/common';
import { RecognizedPatternsController } from './recognized-patterns.controller';
import { RecognizedPatternsService } from './recognized-patterns.service';

/** RecognizedPatternsModule — public API. */
@Module({
  controllers: [RecognizedPatternsController],
  providers: [RecognizedPatternsService],
})
export class RecognizedPatternsModule {}
