// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBody,
  ApiQuery,
  ApiParam,
} from '@nestjs/swagger';
import { WatchlistService } from './watchlist.service';
import { COLOR_INDEX_MAX, COLOR_INDEX_MIN } from '../config/constants';
import {
  WatchlistResponseDto,
  AddSymbolRequestDto,
  AddSymbolResponseDto,
  RemoveSymbolResponseDto,
  CreateListRequestDto,
  CreateListResponseDto,
  DeleteListResponseDto,
  WatchlistPricesRequestDto,
  WatchlistPriceEntryDto,
} from './dto/watchlist.dto';

/** Nest HTTP controller for watchlist lists, items, and bulk prices. */
@ApiTags('watchlist')
@Controller('watchlist')
export class WatchlistController {
  /** Injects WatchlistService. */
  constructor(private readonly watchlistService: WatchlistService) {}

  /** Returns bulk last prices for watchlist symbols. */
  @Post('prices')
  @ApiOperation({
    summary: 'Bulk watchlist prices',
    description:
      'Returns last_price, price_at_utc_midnight (fixed UTC midnight), volume for each symbol+exchange_id (REST fallback when WS unavailable).',
  })
  @ApiBody({ type: WatchlistPricesRequestDto })
  @ApiResponse({
    status: 200,
    description: 'List of price entries',
    type: [WatchlistPriceEntryDto],
  })
  async watchlistPrices(
    @Body() body: WatchlistPricesRequestDto,
  ): Promise<WatchlistPriceEntryDto[]> {
    return this.watchlistService.watchlistPrices({ items: body?.items ?? [] });
  }

  /** Returns all watchlist lists with their items. */
  @Get()
  @ApiOperation({
    summary: 'Get watchlist',
    description: 'Retrieve all lists with their items',
  })
  @ApiResponse({
    status: 200,
    description: 'Successfully retrieved watchlist',
    type: WatchlistResponseDto,
  })
  async getWatchlist(): Promise<WatchlistResponseDto> {
    const response = await this.watchlistService.getWatchlist();
    return response;
  }

  /** Returns lists. */
  @Get('lists')
  @ApiOperation({
    summary: 'Get watchlist lists',
    description: 'Retrieve all watchlist lists',
  })
  @ApiResponse({
    status: 200,
    description: 'Successfully retrieved lists',
    type: [CreateListResponseDto],
  })
  async getLists(): Promise<CreateListResponseDto[]> {
    return this.watchlistService.getLists();
  }

  /** Creates list. */
  @Post('lists')
  @ApiOperation({
    summary: 'Create watchlist list',
    description: 'Create a new watchlist list',
  })
  @ApiBody({ type: CreateListRequestDto })
  @ApiResponse({
    status: 201,
    description: 'List successfully created',
    type: CreateListResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Invalid request',
  })
  async createList(
    @Body() body: CreateListRequestDto,
  ): Promise<CreateListResponseDto> {
    if (!body.name) {
      throw new BadRequestException('Name is required');
    }
    if (
      body.color_index < COLOR_INDEX_MIN ||
      body.color_index > COLOR_INDEX_MAX
    ) {
      throw new BadRequestException(
        `color_index must be between ${COLOR_INDEX_MIN} and ${COLOR_INDEX_MAX}`,
      );
    }
    return this.watchlistService.createList(body.name, body.color_index);
  }

  /** Deletes list. */
  @Delete('lists/:id')
  @ApiOperation({
    summary: 'Delete watchlist list',
    description: 'Delete a watchlist list and its items',
  })
  @ApiParam({ name: 'id', type: Number, description: 'List ID' })
  @ApiResponse({
    status: 200,
    description: 'List successfully deleted',
    type: DeleteListResponseDto,
  })
  async deleteList(@Param('id') id: number): Promise<DeleteListResponseDto> {
    await this.watchlistService.deleteList(id);
    return { message: 'List deleted' };
  }

  /** Adds symbol. */
  @Post()
  @ApiOperation({
    summary: 'Add symbol to watchlist',
    description: 'Add a trading symbol to a specific watchlist list',
  })
  @ApiBody({ type: AddSymbolRequestDto })
  @ApiResponse({
    status: 201,
    description: 'Symbol successfully added to watchlist',
    type: AddSymbolResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Symbol or list_id is required',
  })
  async addSymbol(@Body() body: AddSymbolRequestDto) {
    if (!body.symbol) {
      throw new BadRequestException('Symbol is required');
    }
    if (body.exchange_id == null) {
      throw new BadRequestException('exchange_id is required');
    }
    if (body.list_id == null) {
      throw new BadRequestException('list_id is required');
    }
    return this.watchlistService.addSymbol(
      body.symbol,
      Number(body.exchange_id),
      Number(body.list_id),
      body.market_type,
    );
  }

  /** Removes symbol. */
  @Delete()
  @ApiOperation({
    summary: 'Remove symbol from watchlist',
    description:
      'Remove a trading symbol (and exchange) from a specific watchlist list',
  })
  @ApiQuery({ name: 'symbol', required: true, example: 'BTCUSDT' })
  @ApiQuery({
    name: 'exchange_id',
    required: true,
    description: 'Exchange id',
    type: Number,
  })
  @ApiQuery({
    name: 'list_id',
    required: true,
    description: 'List id',
    type: Number,
  })
  @ApiQuery({
    name: 'market_type',
    required: false,
    description: 'Market type (spot or perpetual; default spot)',
    example: 'spot',
  })
  @ApiResponse({
    status: 200,
    description: 'Symbol successfully removed from watchlist',
    type: RemoveSymbolResponseDto,
  })
  async removeSymbol(
    @Query('symbol') symbol: string,
    @Query('exchange_id') exchangeId: number,
    @Query('list_id') listId: number,
    @Query('market_type') marketType?: string,
  ): Promise<RemoveSymbolResponseDto> {
    await this.watchlistService.removeSymbol(
      symbol,
      Number(exchangeId),
      Number(listId),
      marketType,
    );
    return { message: 'Symbol removed from watchlist' };
  }
}
