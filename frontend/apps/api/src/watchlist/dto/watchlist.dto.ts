// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ApiProperty } from '@nestjs/swagger';

/** WatchlistItemDto — public API. */
export class WatchlistItemDto {
  @ApiProperty({ example: 'BTCUSDT' })
  symbol: string;
  @ApiProperty({ example: 1, description: 'Exchange id' })
  exchange_id: number;
  @ApiProperty({ example: '1', description: 'exchange_id as string' })
  exchange: string;
  @ApiProperty({
    example: 'spot',
    description: 'Market type (spot or perpetual)',
    required: false,
  })
  market_type?: string;
  @ApiProperty({ example: 1, description: 'List ID', required: false })
  list_id?: number;
}

/** WatchlistListDto — public API. */
export class WatchlistListDto {
  @ApiProperty({ example: 1, description: 'List ID' })
  id: number;

  @ApiProperty({ example: 'default', description: 'User ID' })
  user_id: string;

  @ApiProperty({ example: 'My List', description: 'List name' })
  name: string;

  @ApiProperty({ example: 0, description: 'Color index (0-4)' })
  color_index: number;

  @ApiProperty({
    example: '2024-01-01T00:00:00Z',
    description: 'Creation timestamp',
  })
  created_at: string;
}

/** WatchlistListWithItemsDto — public API. */
export class WatchlistListWithItemsDto extends WatchlistListDto {
  @ApiProperty({
    description: 'Items in this list',
    type: [WatchlistItemDto],
  })
  items: WatchlistItemDto[];
}

/** WatchlistResponseDto — public API. */
export class WatchlistResponseDto {
  @ApiProperty({
    description: 'Lists with their items',
    type: [WatchlistListWithItemsDto],
  })
  lists: WatchlistListWithItemsDto[];
}

/** AddSymbolRequestDto — public API. */
export class AddSymbolRequestDto {
  @ApiProperty({
    description: 'Trading symbol to add to watchlist',
    example: 'BTCUSDT',
  })
  symbol: string;

  @ApiProperty({
    description: 'Exchange id',
    example: 1,
  })
  exchange_id: number;

  @ApiProperty({
    description: 'List ID',
    example: 1,
  })
  list_id: number;

  @ApiProperty({
    description: 'Market type (spot or perpetual)',
    example: 'spot',
    required: false,
  })
  market_type?: string;
}

/** AddSymbolResponseDto — public API. */
export class AddSymbolResponseDto {
  @ApiProperty({
    description: 'Watchlist item that was added',
  })
  id: number;

  @ApiProperty({
    description: 'User ID',
    example: 'default',
  })
  user_id: string;

  @ApiProperty({
    description: 'Trading symbol',
    example: 'BTCUSDT',
  })
  symbol: string;

  @ApiProperty({
    description: 'List ID',
    example: 1,
    required: false,
  })
  list_id?: number;

  @ApiProperty({
    description: 'Creation timestamp',
    example: '2024-01-01T00:00:00Z',
  })
  created_at: string;
}

/** RemoveSymbolResponseDto — public API. */
export class RemoveSymbolResponseDto {
  @ApiProperty({
    description: 'Success message',
    example: 'Symbol removed from watchlist',
  })
  message: string;
}

/** CreateListRequestDto — public API. */
export class CreateListRequestDto {
  @ApiProperty({
    description: 'List name',
    example: 'My Watchlist',
  })
  name: string;

  @ApiProperty({
    description: 'Color index (0-4)',
    example: 0,
  })
  color_index: number;
}

/** CreateListResponseDto — public API. */
export class CreateListResponseDto extends WatchlistListDto {}

/** DeleteListResponseDto — public API. */
export class DeleteListResponseDto {
  @ApiProperty({
    description: 'Success message',
    example: 'List deleted',
  })
  message: string;
}

/** WatchlistPriceItemDto — public API. */
export class WatchlistPriceItemDto {
  @ApiProperty({ description: 'Trading symbol', example: 'BTCUSDT' })
  symbol: string;
  @ApiProperty({ description: 'Exchange id', example: 1 })
  exchange_id: number;
}

/** WatchlistPricesRequestDto — public API. */
export class WatchlistPricesRequestDto {
  @ApiProperty({
    type: [WatchlistPriceItemDto],
    description: 'List of symbol + exchange_id to fetch prices for',
  })
  items: WatchlistPriceItemDto[];
}

/** WatchlistPriceEntryDto — public API. */
export class WatchlistPriceEntryDto {
  @ApiProperty({ description: 'Trading symbol', example: 'BTCUSDT' })
  symbol: string;
  @ApiProperty({ description: 'Exchange id', example: 1 })
  exchange_id: number;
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
