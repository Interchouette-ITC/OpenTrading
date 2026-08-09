// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ApiProperty } from '@nestjs/swagger';

/** Raw market data; omits 24h percent change. */
export class RawMarketDataDto {
  @ApiProperty({ description: 'Trading symbol', example: 'BTCUSDT' })
  symbol: string;

  @ApiProperty({ description: 'Last price', example: 50000.0 })
  last_price: number;

  @ApiProperty({
    description:
      'Price at UTC midnight (fixed daily reference). Not rolling 24h ago.',
    example: 49000.0,
  })
  price_at_utc_midnight: number;

  @ApiProperty({ description: 'Volume (24h)', example: 1234567.89 })
  volume: number;
}

/** CandleDto — public API. */
export class CandleDto {
  @ApiProperty({
    description: 'Open time (Unix timestamp)',
    example: 1609459200000,
  })
  open_time: number;

  @ApiProperty({
    description: 'Open price',
    example: 50000.0,
  })
  open: number;

  @ApiProperty({
    description: 'High price',
    example: 51000.0,
  })
  high: number;

  @ApiProperty({
    description: 'Low price',
    example: 49000.0,
  })
  low: number;

  @ApiProperty({
    description: 'Close price',
    example: 50500.0,
  })
  close: number;

  @ApiProperty({
    description: 'Volume',
    example: 1234567.89,
  })
  volume: number;
}

/** MarketNotFoundErrorDto — public API. */
export class MarketNotFoundErrorDto {
  @ApiProperty({
    description: 'Error message',
    example: 'Market not found',
  })
  error: string;
}
