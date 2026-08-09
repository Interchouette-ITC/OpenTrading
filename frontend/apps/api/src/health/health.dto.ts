// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ApiProperty } from '@nestjs/swagger';

/** HealthResponseDto — public API. */
export class HealthResponseDto {
  @ApiProperty({ example: 'healthy' })
  status!: string;

  @ApiProperty({ example: 'OpenTrading API' })
  service!: string;

  @ApiProperty({ example: '1.0.0' })
  version!: string;
}
