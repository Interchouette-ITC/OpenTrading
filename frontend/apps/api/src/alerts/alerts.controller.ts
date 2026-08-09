// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AlertsService } from './alerts.service';
import type { AlertDefinition, AlertStoreData } from './alert-types';
import { COLOR_INDEX_MAX, COLOR_INDEX_MIN } from '../config/constants';
import {
  AlertStoreResponseDto,
  CreateAlertGroupDto,
  MessageResponseDto,
  PatchAlertDto,
  RecordFiringDto,
  RenameAlertGroupDto,
  SetGroupEnabledDto,
  UpdateAlertPreferencesDto,
} from './dto/alerts.dto';

/** Nest HTTP controller for alert store, groups, history, and definitions. */
@ApiTags('alerts')
@Controller('alerts')
export class AlertsController {
  /** Injects AlertsService. */
  constructor(private readonly alertsService: AlertsService) {}

  /** Returns the full alert store. */
  @Get()
  @ApiOperation({
    summary: 'Get alert store',
    description: 'Retrieve preferences, groups, alerts, and firing history',
  })
  @ApiResponse({ status: 200, type: AlertStoreResponseDto })
  async getStore(): Promise<AlertStoreData> {
    return this.alertsService.getStore();
  }

  /** Updates preferences. */
  @Patch('preferences')
  @ApiOperation({ summary: 'Update alert preferences' })
  @ApiBody({ type: UpdateAlertPreferencesDto })
  async updatePreferences(@Body() body: UpdateAlertPreferencesDto) {
    return this.alertsService.updatePreferences(body);
  }

  /** Creates group. */
  @Post('groups')
  @ApiOperation({ summary: 'Create alert group' })
  @ApiBody({ type: CreateAlertGroupDto })
  async createGroup(@Body() body: CreateAlertGroupDto) {
    if (!body.name?.trim()) {
      throw new BadRequestException('Name is required');
    }
    if (
      body.colorIndex < COLOR_INDEX_MIN ||
      body.colorIndex > COLOR_INDEX_MAX
    ) {
      throw new BadRequestException(
        `colorIndex must be between ${COLOR_INDEX_MIN} and ${COLOR_INDEX_MAX}`,
      );
    }
    return this.alertsService.createGroup(body.name, body.colorIndex, body.id);
  }

  /** Sets group enabled. */
  @Patch('groups/:id/enabled')
  @ApiOperation({ summary: 'Bulk enable or disable alerts in a group' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: SetGroupEnabledDto })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async setGroupEnabled(
    @Param('id') id: string,
    @Body() body: SetGroupEnabledDto,
  ): Promise<MessageResponseDto> {
    await this.alertsService.setGroupEnabled(id, body.enabled);
    return { message: 'Group alerts updated' };
  }

  /** Renames an alert group. */
  @Patch('groups/:id')
  @ApiOperation({ summary: 'Rename alert group' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: RenameAlertGroupDto })
  async renameGroup(
    @Param('id') id: string,
    @Body() body: RenameAlertGroupDto,
  ) {
    if (!body.name?.trim()) {
      throw new BadRequestException('Name is required');
    }
    return this.alertsService.renameGroup(id, body.name);
  }

  /** Deletes group. */
  @Delete('groups/:id')
  @ApiOperation({ summary: 'Delete alert group' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async deleteGroup(@Param('id') id: string): Promise<MessageResponseDto> {
    await this.alertsService.deleteGroup(id);
    return { message: 'Group deleted' };
  }

  /** Deletes one firing history entry. */
  @Delete('history/:firingId')
  @ApiOperation({ summary: 'Delete one firing history entry' })
  @ApiParam({ name: 'firingId', type: String })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async deleteFiring(
    @Param('firingId') firingId: string,
  ): Promise<MessageResponseDto> {
    await this.alertsService.deleteFiring(firingId);
    return { message: 'Firing deleted' };
  }

  /** Clears all firing history. */
  @Delete('history')
  @ApiOperation({ summary: 'Clear firing history' })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async clearHistory(): Promise<MessageResponseDto> {
    await this.alertsService.clearHistory();
    return { message: 'History cleared' };
  }

  /** Creates alert. */
  @Post()
  @ApiOperation({ summary: 'Create alert' })
  @ApiBody({ type: 'object' })
  async createAlert(@Body() body: AlertDefinition) {
    return this.alertsService.createAlert(body);
  }

  /** Record firing. */
  @Post(':id/firings')
  @ApiOperation({ summary: 'Record alert firing' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: RecordFiringDto })
  async recordFiring(@Param('id') id: string, @Body() body: RecordFiringDto) {
    if (!body.symbol?.trim()) {
      throw new BadRequestException('symbol is required');
    }
    if (!body.summary?.trim()) {
      throw new BadRequestException('summary is required');
    }
    return this.alertsService.recordFiring(
      id,
      body.symbol,
      body.summary,
      body.payload,
    );
  }

  /** Upserts alert. */
  @Put(':id')
  @ApiOperation({ summary: 'Upsert alert' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: 'object' })
  async upsertAlert(@Param('id') id: string, @Body() body: AlertDefinition) {
    if (body.id !== id) {
      throw new BadRequestException('Alert id mismatch');
    }
    return this.alertsService.upsertAlert(body);
  }

  /** Patches alert. */
  @Patch(':id')
  @ApiOperation({ summary: 'Partially update alert' })
  @ApiParam({ name: 'id', type: String })
  @ApiBody({ type: PatchAlertDto })
  async patchAlert(@Param('id') id: string, @Body() body: PatchAlertDto) {
    return this.alertsService.patchAlert(id, {
      ...(body.enabled !== undefined ? { enabled: body.enabled } : {}),
      ...(body.groupId !== undefined
        ? { groupId: body.groupId ?? undefined }
        : {}),
    });
  }

  /** Deletes alert. */
  @Delete(':id')
  @ApiOperation({ summary: 'Delete alert' })
  @ApiParam({ name: 'id', type: String })
  @ApiResponse({ status: 200, type: MessageResponseDto })
  async deleteAlert(@Param('id') id: string): Promise<MessageResponseDto> {
    await this.alertsService.deleteAlert(id);
    return { message: 'Alert deleted' };
  }
}
