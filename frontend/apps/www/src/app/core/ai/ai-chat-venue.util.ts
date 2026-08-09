// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type { WatchlistItem } from '../market/watchlist.service';
import type { AiChatConversationFacadeService } from './ai-chat-conversation-facade.service';

export interface AiChatVenueLabel {
  exchangeId: number;
  exchange: string;
}

/** Resolves exchange label metadata for a symbol in ai-chat sidebars. */
export function resolveAiChatVenueForSymbol(
  symbol: string,
  facade: AiChatConversationFacadeService,
  watchlistItems: WatchlistItem[],
  chartExchangeId: number | null | undefined,
): AiChatVenueLabel | null {
  const resolved = facade.resolveDetailSelectionForSymbol(
    symbol,
    watchlistItems,
    chartExchangeId ?? undefined,
  );
  if (!resolved) {
    return null;
  }
  return {
    exchangeId: resolved.exchangeId,
    exchange: resolved.exchange,
  };
}
