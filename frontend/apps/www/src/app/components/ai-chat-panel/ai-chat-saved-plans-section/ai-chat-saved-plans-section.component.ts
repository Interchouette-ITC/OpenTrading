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
import type { TradingPlan } from '../../../core/pattern/trading-plan.service';
import { ChatMessageBodyComponent } from '../../chat-message-body/chat-message-body.component';
import { formatTradingPlanJsonFence } from '../../../core/pattern/trading-plan-format.util';
import {
  isPlanDirectionBearish,
  isPlanDirectionBullish,
} from '../../../core/pattern/trading-plan-price.util';
import { AssetIconComponent } from '../../asset-icon/asset-icon.component';
import { ExchangeLogoComponent } from '../../exchange-logo/exchange-logo.component';
import { AiChatConversationFacadeService } from '../../../core/ai/ai-chat-conversation-facade.service';
import { WatchlistService } from '../../../core/market/watchlist.service';
import { ChartSelectionService } from '../../../core/chart/load/chart-selection.service';
import { symbolToBase } from '../../../core/market/asset-name.util';
import { resolveAiChatVenueForSymbol } from '../../../core/ai/ai-chat-venue.util';

/** AiChatSavedPlansSectionComponent — public API. */
@Component({
  selector: 'app-ai-chat-saved-plans-section',
  standalone: true,
  imports: [
    DatePipe,
    ChatMessageBodyComponent,
    AssetIconComponent,
    ExchangeLogoComponent,
  ],
  templateUrl: './ai-chat-saved-plans-section.component.html',
  styleUrl: './ai-chat-saved-plans-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class AiChatSavedPlansSectionComponent {
  readonly plans = input.required<TradingPlan[]>();
  readonly sectionExpanded = input.required<boolean>();
  readonly collapsedPlanIds = input.required<ReadonlySet<number>>();

  readonly toggleSection = output<void>();
  readonly togglePlanExpanded = output<number>();
  readonly deletePlan = output<TradingPlan>();

  private readonly conversationFacade = inject(AiChatConversationFacadeService);
  private readonly watchlistService = inject(WatchlistService);
  private readonly chartSelection = inject(ChartSelectionService);

  protected readonly watchlistItems = computed(() =>
    this.watchlistService.currentListItems(),
  );

  protected readonly symbolToBase = symbolToBase;

  protected readonly isPlanDirectionBearish = isPlanDirectionBearish;
  protected readonly isPlanDirectionBullish = isPlanDirectionBullish;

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

  protected plansSectionLabel(count: number): string {
    return count === 1 ? 'Trading plan' : 'Trading plans';
  }

  protected isPlanExpanded(planId: number): boolean {
    return !this.collapsedPlanIds().has(planId);
  }

  protected planJsonFence(plan: TradingPlan): string {
    return formatTradingPlanJsonFence(plan);
  }
}
