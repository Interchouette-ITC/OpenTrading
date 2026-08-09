// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { APP_VERSION } from '../app-version';
import { Public } from '../session/public.decorator';
import { HealthResponseDto } from './health.dto';

/** HealthController — public API. */
@ApiTags('Health')
@Controller('health')
@Public()
export class HealthController {
  /** Health. */
  @Get()
  @ApiOperation({
    summary: 'Health check',
    description: 'Readiness and liveness',
  })
  @ApiResponse({
    status: 200,
    description: 'Service is healthy',
    type: HealthResponseDto,
  })
  health(): HealthResponseDto {
    return {
      status: 'healthy',
      service: 'OpenTrading API',
      version: APP_VERSION,
    };
  }
}
