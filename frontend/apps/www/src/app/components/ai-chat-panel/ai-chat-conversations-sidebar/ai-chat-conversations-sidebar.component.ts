// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  ViewEncapsulation,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import type { Conversation } from '../../../core/ai/conversation.service';
import { AiChatConversationFacadeService } from '../../../core/ai/ai-chat-conversation-facade.service';
import { WatchlistService } from '../../../core/market/watchlist.service';
import { ChartSelectionService } from '../../../core/chart/load/chart-selection.service';
import { AssetIconComponent } from '../../asset-icon/asset-icon.component';
import { ExchangeLogoComponent } from '../../exchange-logo/exchange-logo.component';
import { symbolToBase } from '../../../core/market/asset-name.util';
import { resolveAiChatVenueForSymbol } from '../../../core/ai/ai-chat-venue.util';

/** AiChatConversationsSidebarComponent — public API. */
@Component({
  selector: 'app-ai-chat-conversations-sidebar',
  standalone: true,
  imports: [DatePipe, AssetIconComponent, ExchangeLogoComponent],
  templateUrl: './ai-chat-conversations-sidebar.component.html',
  styleUrl: './ai-chat-conversations-sidebar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class AiChatConversationsSidebarComponent {
  readonly collapsed = input.required<boolean>();
  readonly loading = input.required<boolean>();
  readonly conversations = input.required<Conversation[]>();
  readonly selectedConversationId = input<number | null>(null);
  readonly newConversationDisabled = input.required<boolean>();
  readonly newConversationTitle = input.required<string>();

  readonly sidebarToggle = output<void>();
  readonly newConversation = output<void>();
  readonly selectConversation = output<Conversation>();
  readonly deleteConversation = output<Conversation>();

  private readonly conversationFacade = inject(AiChatConversationFacadeService);
  private readonly watchlistService = inject(WatchlistService);
  private readonly chartSelection = inject(ChartSelectionService);

  protected readonly watchlistItems = computed(() =>
    this.watchlistService.currentListItems(),
  );

  protected readonly symbolToBase = symbolToBase;

  protected isConversationSymbolInWatchlist(symbol: string): boolean {
    return this.conversationFacade.isConversationSymbolInWatchlist(
      symbol,
      this.watchlistItems(),
    );
  }

  protected venueForSymbol(
    symbol: string,
  ): { exchangeId: number; exchange: string } | null {
    return resolveAiChatVenueForSymbol(
      symbol,
      this.conversationFacade,
      this.watchlistItems(),
      this.chartSelection.selection()?.exchangeId,
    );
  }
}
