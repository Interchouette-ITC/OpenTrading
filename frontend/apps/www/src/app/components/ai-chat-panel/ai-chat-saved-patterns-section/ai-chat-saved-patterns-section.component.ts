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
import type { RecognizedPattern } from '../../../core/pattern/recognized-pattern.service';
import { ChatMessageBodyComponent } from '../../chat-message-body/chat-message-body.component';
import { AssetIconComponent } from '../../asset-icon/asset-icon.component';
import { ExchangeLogoComponent } from '../../exchange-logo/exchange-logo.component';
import { AiChatConversationFacadeService } from '../../../core/ai/ai-chat-conversation-facade.service';
import { WatchlistService } from '../../../core/market/watchlist.service';
import { ChartSelectionService } from '../../../core/chart/load/chart-selection.service';
import { symbolToBase } from '../../../core/market/asset-name.util';
import { resolveAiChatVenueForSymbol } from '../../../core/ai/ai-chat-venue.util';

/** AiChatSavedPatternsSectionComponent — public API. */
@Component({
  selector: 'app-ai-chat-saved-patterns-section',
  standalone: true,
  imports: [
    DatePipe,
    ChatMessageBodyComponent,
    AssetIconComponent,
    ExchangeLogoComponent,
  ],
  templateUrl: './ai-chat-saved-patterns-section.component.html',
  styleUrl: './ai-chat-saved-patterns-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class AiChatSavedPatternsSectionComponent {
  readonly patterns = input.required<RecognizedPattern[]>();
  readonly sectionExpanded = input.required<boolean>();
  readonly collapsedPatternIds = input.required<ReadonlySet<number>>();

  readonly toggleSection = output<void>();
  readonly togglePatternExpanded = output<number>();
  readonly deletePattern = output<RecognizedPattern>();

  private readonly conversationFacade = inject(AiChatConversationFacadeService);
  private readonly watchlistService = inject(WatchlistService);
  private readonly chartSelection = inject(ChartSelectionService);

  protected readonly watchlistItems = computed(() =>
    this.watchlistService.currentListItems(),
  );

  protected readonly symbolToBase = symbolToBase;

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

  protected patternsSectionLabel(count: number): string {
    return count === 1 ? 'Recognized pattern' : 'Recognized patterns';
  }

  protected isPatternExpanded(patternId: number): boolean {
    return !this.collapsedPatternIds().has(patternId);
  }
}
