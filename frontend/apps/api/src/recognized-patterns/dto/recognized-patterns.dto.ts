// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ApiProperty } from '@nestjs/swagger';

/** PatternScreenshotDto — public API. */
export class PatternScreenshotDto {
  @ApiProperty()
  label: string;

  @ApiProperty({ description: 'Base64 data URL (PNG or SVG)' })
  dataUrl: string;

  @ApiProperty({
    required: false,
    enum: ['image/png', 'image/svg+xml'],
    description: 'MIME type of dataUrl; inferred from prefix when omitted',
  })
  mimeType?: 'image/png' | 'image/svg+xml';
}

/** DetectedPatternDto — public API. */
export class DetectedPatternDto {
  @ApiProperty({ required: false })
  id?: string;

  @ApiProperty({ required: false })
  name?: string;

  @ApiProperty({ required: false })
  bias?: string;

  @ApiProperty({ required: false })
  comment?: string;
}

/** PatternPayloadDto — public API. */
export class PatternPayloadDto {
  @ApiProperty({ type: [DetectedPatternDto] })
  patterns: DetectedPatternDto[];
}

/** CreateRecognizedPatternDto — public API. */
export class CreateRecognizedPatternDto {
  @ApiProperty({ description: 'Ticker symbol' })
  symbol: string;

  @ApiProperty({
    description: 'Structured pattern payload',
    type: PatternPayloadDto,
  })
  pattern: PatternPayloadDto;

  @ApiProperty({
    required: false,
    description: 'Annotated chart screenshot',
    type: PatternScreenshotDto,
  })
  screenshot?: PatternScreenshotDto;
}

/** RecognizedPatternDto — public API. */
export class RecognizedPatternDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  symbol: string;

  @ApiProperty()
  user_id: string;

  @ApiProperty()
  pattern_name: string;

  @ApiProperty()
  bias: string;

  @ApiProperty({ type: PatternPayloadDto })
  patterns_json: PatternPayloadDto;

  @ApiProperty({ required: false, type: PatternScreenshotDto })
  screenshot_json?: PatternScreenshotDto | null;

  @ApiProperty({ description: 'Display text for list view' })
  content: string;

  @ApiProperty()
  created_at: string;
}

/** ListRecognizedPatternsResponseDto — public API. */
export class ListRecognizedPatternsResponseDto {
  @ApiProperty({ type: [RecognizedPatternDto] })
  recognized_patterns: RecognizedPatternDto[];
}
