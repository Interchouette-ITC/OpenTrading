// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { ApiProperty } from '@nestjs/swagger';

/** ConversationMessageDto — public API. */
export class ConversationMessageDto {
  @ApiProperty({ enum: ['system', 'user', 'assistant'] })
  role: 'system' | 'user' | 'assistant';

  @ApiProperty()
  content: string;
}

/** ConversationDto — public API. */
export class ConversationDto {
  @ApiProperty()
  id: number;

  @ApiProperty()
  symbol: string;

  @ApiProperty()
  user_id: string;

  @ApiProperty({ description: 'LLM provider for this conversation' })
  provider: string;

  @ApiProperty({ required: false, description: 'LLM model override' })
  model?: string;

  @ApiProperty({ type: [ConversationMessageDto] })
  messages: ConversationMessageDto[];

  @ApiProperty()
  created_at: string;

  @ApiProperty()
  updated_at: string;
}

/** ListConversationsResponseDto — public API. */
export class ListConversationsResponseDto {
  @ApiProperty({ type: [ConversationDto] })
  conversations: ConversationDto[];
}

/** CreateConversationRequestDto — public API. */
export class CreateConversationRequestDto {
  @ApiProperty({ description: 'Ticker symbol (e.g. BTCUSDT)' })
  symbol: string;

  @ApiProperty({ required: false, description: 'User ID (default: default)' })
  user_id?: string;

  @ApiProperty({
    required: false,
    description: 'LLM provider (default: ollama)',
  })
  provider?: string;

  @ApiProperty({ required: false, description: 'LLM model override' })
  model?: string;

  @ApiProperty({
    required: false,
    type: [ConversationMessageDto],
    description: 'Initial messages (default: [])',
  })
  messages?: ConversationMessageDto[];
}

/** AppendConversationMessageRequestDto — public API. */
export class AppendConversationMessageRequestDto {
  @ApiProperty({ type: ConversationMessageDto })
  message: ConversationMessageDto;

  @ApiProperty({ required: false, description: 'LLM provider to store' })
  provider?: string;

  @ApiProperty({ required: false, description: 'LLM model to store' })
  model?: string;
}

/** UpdateConversationRequestDto — public API. */
export class UpdateConversationRequestDto {
  @ApiProperty({
    required: false,
    type: [ConversationMessageDto],
    description:
      'Full message list when replacing history; omit for metadata-only',
  })
  messages?: ConversationMessageDto[];

  @ApiProperty({ required: false, description: 'LLM provider to store' })
  provider?: string;

  @ApiProperty({ required: false, description: 'LLM model to store' })
  model?: string;
}
