// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ApiProperty } from '@nestjs/swagger';
import { PatternScreenshotDto } from '../../recognized-patterns/dto/recognized-patterns.dto';

/** CreatePlanBodyDto — public API. */
export class CreatePlanBodyDto {
  @ApiProperty({ description: 'Direction (e.g. LONG, SHORT)' })
  direction: string;

  @ApiProperty({ description: 'Entry level or zone' })
  entry: string;

  @ApiProperty({ type: [String], description: 'Target levels' })
  targets: string[];

  @ApiProperty({ description: 'Invalidation level or condition' })
  invalidation: string;

  @ApiProperty({ description: 'Timing estimate (required)' })
  timing: string;
}

/** CreateTradingPlanDto — public API. */
export class CreateTradingPlanDto {
  @ApiProperty({ description: 'Ticker symbol' })
  symbol: string;

  @ApiProperty({
    description: 'Structured plan (all fields required)',
    type: CreatePlanBodyDto,
  })
  plan: CreatePlanBodyDto;

  @ApiProperty({
    required: false,
    type: PatternScreenshotDto,
    description: 'Annotated chart screenshot (base64 data URL)',
  })
  screenshot?: PatternScreenshotDto;
}

/** TradingPlanDto — public API. */
export class TradingPlanDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  symbol: string;

  @ApiProperty()
  user_id: string;

  @ApiProperty()
  direction: string;

  @ApiProperty()
  entry: string;

  @ApiProperty({ type: [String] })
  targets: string[];

  @ApiProperty()
  invalidation: string;

  @ApiProperty()
  timing: string;

  @ApiProperty({ description: 'Display text for list view' })
  content: string;

  @ApiProperty({
    required: false,
    type: PatternScreenshotDto,
    description: 'Annotated chart screenshot when saved from pattern reco',
  })
  screenshot_json?: PatternScreenshotDto | null;

  @ApiProperty()
  created_at: string;
}

/** ListTradingPlansResponseDto — public API. */
export class ListTradingPlansResponseDto {
  @ApiProperty({ type: [TradingPlanDto] })
  trading_plans: TradingPlanDto[];
}
