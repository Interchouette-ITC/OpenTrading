// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** AlertPreferencesDto — public API. */
export class AlertPreferencesDto {
  @ApiProperty()
  globalMute!: boolean;

  @ApiProperty()
  globalVolume!: number;

  @ApiProperty()
  pauseWhenHidden!: boolean;
}

/** AlertGroupDto — public API. */
export class AlertGroupDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  colorIndex!: number;
}

/** AlertStoreResponseDto — public API. */
export class AlertStoreResponseDto {
  @ApiProperty({ example: 1 })
  version!: number;

  @ApiProperty({ type: AlertPreferencesDto })
  preferences!: AlertPreferencesDto;

  @ApiProperty({ type: [AlertGroupDto] })
  groups!: AlertGroupDto[];

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  alerts!: Record<string, unknown>[];

  @ApiProperty({ type: 'array', items: { type: 'object' } })
  history!: Record<string, unknown>[];
}

/** UpdateAlertPreferencesDto — public API. */
export class UpdateAlertPreferencesDto {
  @ApiPropertyOptional()
  globalMute?: boolean;

  @ApiPropertyOptional()
  globalVolume?: number;

  @ApiPropertyOptional()
  pauseWhenHidden?: boolean;
}

/** CreateAlertGroupDto — public API. */
export class CreateAlertGroupDto {
  @ApiProperty()
  name!: string;

  @ApiProperty({ minimum: 0, maximum: 4 })
  colorIndex!: number;

  @ApiPropertyOptional()
  id?: string;
}

/** RenameAlertGroupDto — public API. */
export class RenameAlertGroupDto {
  @ApiProperty()
  name!: string;
}

/** SetGroupEnabledDto — public API. */
export class SetGroupEnabledDto {
  @ApiProperty()
  enabled!: boolean;
}

/** PatchAlertDto — public API. */
export class PatchAlertDto {
  @ApiPropertyOptional()
  enabled?: boolean;

  @ApiPropertyOptional({ nullable: true })
  groupId?: string | null;
}

/** RecordFiringDto — public API. */
export class RecordFiringDto {
  @ApiProperty()
  symbol!: string;

  @ApiProperty()
  summary!: string;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  payload?: Record<string, unknown>;
}

/** MessageResponseDto — public API. */
export class MessageResponseDto {
  @ApiProperty()
  message!: string;
}
