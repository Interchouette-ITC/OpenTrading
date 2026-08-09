// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DestroyRef, inject, Injectable } from '@angular/core';
import type { LlmProviderId } from '../constants/llm-providers.constants';
import {
  AI_CHAT_CONV_FINANCE_MODEL_STORAGE_PREFIX,
  AI_CHAT_CONV_FINANCE_PROVIDER_STORAGE_PREFIX,
  AI_CHAT_CONV_MODEL_STORAGE_PREFIX,
  AI_CHAT_CONV_PROVIDER_STORAGE_PREFIX,
  AI_CHAT_CONV_VISION_MODEL_STORAGE_PREFIX,
  AI_CHAT_CONV_VISION_PROVIDER_STORAGE_PREFIX,
  AI_CHAT_DRAFT_STORAGE_PREFIX,
  AI_CHAT_REQUEST_PATTERN_ILLUSTRATION_STORAGE_PREFIX,
  AI_CHAT_REQUEST_PATTERN_RECO_STORAGE_PREFIX,
  AI_CHAT_REQUEST_PLAN_STORAGE_PREFIX,
  AI_CHAT_REQUEST_RICH_PATTERN_EXPORT_STORAGE_PREFIX,
} from '../constants/storage-keys';
import type { DetailSelection } from '../market/detail.service';
import type { Conversation } from './conversation.service';
import type { WatchlistItem } from '../market/watchlist.service';
import { normalizeMarketType } from '../market/market-type.util';

export interface AiChatSendToggles {
  readonly requestPlan: boolean;
  readonly requestPatternReco: boolean;
  readonly requestRichPatternExport: boolean;
  readonly requestPatternIllustration: boolean;
}

export interface AiChatConversationLlmStorage {
  readonly chatProvider: LlmProviderId | null;
  readonly financeProvider: LlmProviderId | null;
  readonly visionProvider: LlmProviderId | null;
  readonly model: string | null;
  readonly financeModel: string | null;
  readonly visionModel: string | null;
}

/** Draft, send-toggle, and per-conversation LLM localStorage keys. */
@Injectable({
  providedIn: 'root',
})
export class AiChatConversationFacadeService {
  private readonly destroyRef = inject(DestroyRef);

  private draftSaveTimeout: ReturnType<typeof setTimeout> | null = null;

  /** Cancels pending draft save on destroy. */
  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelScheduledDraftSave();
    });
  }

  /** Returns the localStorage key for draft text of the given symbol. */
  getDraftKey(symbol: string): string {
    return AI_CHAT_DRAFT_STORAGE_PREFIX + symbol;
  }

  /** Writes or removes draft text for the symbol in localStorage. */
  saveDraft(symbol: string, text: string): void {
    try {
      const key = this.getDraftKey(symbol);
      if (text.length === 0) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, text);
      }
    } catch {
      // Ignore quota or access errors.
    }
  }

  /** Reads draft text for the symbol from localStorage, or null. */
  loadDraft(symbol: string): string | null {
    try {
      return localStorage.getItem(this.getDraftKey(symbol));
    } catch {
      return null;
    }
  }

  /** Removes stored draft text for the symbol. */
  clearDraft(symbol: string): void {
    try {
      localStorage.removeItem(this.getDraftKey(symbol));
    } catch {
      // Ignore.
    }
  }

  /** Persists send-toggle flags for the symbol in localStorage. */
  saveSendToggles(symbol: string, toggles: AiChatSendToggles): void {
    try {
      localStorage.setItem(
        AiChatConversationFacadeService.getRequestPlanKey(symbol),
        toggles.requestPlan ? '1' : '0',
      );
      localStorage.setItem(
        AiChatConversationFacadeService.getRequestPatternRecoKey(symbol),
        toggles.requestPatternReco ? '1' : '0',
      );
      localStorage.setItem(
        AiChatConversationFacadeService.getRequestRichPatternExportKey(symbol),
        toggles.requestRichPatternExport ? '1' : '0',
      );
      localStorage.setItem(
        AiChatConversationFacadeService.getRequestPatternIllustrationKey(
          symbol,
        ),
        toggles.requestPatternIllustration ? '1' : '0',
      );
    } catch {
      // Ignore quota or access errors.
    }
  }

  /** Loads send-toggle flags for the symbol, clearing invalid pattern-reco combinations. */
  loadSendToggles(
    symbol: string,
    patternRecoSectionAvailable: boolean,
  ): AiChatSendToggles {
    try {
      const requestPlan =
        localStorage.getItem(
          AiChatConversationFacadeService.getRequestPlanKey(symbol),
        ) === '1';
      let requestPatternReco =
        localStorage.getItem(
          AiChatConversationFacadeService.getRequestPatternRecoKey(symbol),
        ) === '1';
      let requestRichPatternExport =
        localStorage.getItem(
          AiChatConversationFacadeService.getRequestRichPatternExportKey(
            symbol,
          ),
        ) === '1';
      let requestPatternIllustration =
        localStorage.getItem(
          AiChatConversationFacadeService.getRequestPatternIllustrationKey(
            symbol,
          ),
        ) === '1';
      if (requestPatternReco && !patternRecoSectionAvailable) {
        requestPatternReco = false;
      }
      if (
        (requestRichPatternExport ||
          requestPatternIllustration ||
          requestPatternReco) &&
        !patternRecoSectionAvailable
      ) {
        requestRichPatternExport = false;
        requestPatternIllustration = false;
      }
      if (requestRichPatternExport && !requestPatternReco) {
        requestRichPatternExport = false;
      }
      if (requestPatternIllustration && !requestPatternReco) {
        requestPatternIllustration = false;
      }
      if (requestPatternIllustration && requestRichPatternExport) {
        requestRichPatternExport = false;
      }
      return {
        requestPlan,
        requestPatternReco,
        requestRichPatternExport,
        requestPatternIllustration,
      };
    } catch {
      return {
        requestPlan: false,
        requestPatternReco: false,
        requestRichPatternExport: false,
        requestPatternIllustration: false,
      };
    }
  }

  /** Removes stored send-toggle keys for the symbol. */
  clearSendToggles(symbol: string): void {
    try {
      localStorage.removeItem(
        AiChatConversationFacadeService.getRequestPlanKey(symbol),
      );
      localStorage.removeItem(
        AiChatConversationFacadeService.getRequestPatternRecoKey(symbol),
      );
      localStorage.removeItem(
        AiChatConversationFacadeService.getRequestRichPatternExportKey(symbol),
      );
      localStorage.removeItem(
        AiChatConversationFacadeService.getRequestPatternIllustrationKey(
          symbol,
        ),
      );
    } catch {
      // Ignore.
    }
  }

  /** Persists per-conversation provider and model selections in localStorage. */
  saveConversationLlm(
    id: number,
    chatProvider: LlmProviderId,
    financeProvider: LlmProviderId,
    visionProvider: LlmProviderId,
    model: string | null,
    financeModel: string | null,
    visionModel: string | null,
  ): void {
    try {
      localStorage.setItem(
        AiChatConversationFacadeService.getConvProviderKey(id),
        chatProvider,
      );
      localStorage.setItem(
        AiChatConversationFacadeService.getConvFinanceProviderKey(id),
        financeProvider,
      );
      localStorage.setItem(
        AiChatConversationFacadeService.getConvVisionProviderKey(id),
        visionProvider,
      );
      const modelKey = AiChatConversationFacadeService.getConvModelKey(id);
      if (model && model.length > 0) {
        localStorage.setItem(modelKey, model);
      } else {
        localStorage.removeItem(modelKey);
      }
      const financeModelKey =
        AiChatConversationFacadeService.getConvFinanceModelKey(id);
      if (financeModel && financeModel.length > 0) {
        localStorage.setItem(financeModelKey, financeModel);
      } else {
        localStorage.removeItem(financeModelKey);
      }
      const visionModelKey =
        AiChatConversationFacadeService.getConvVisionModelKey(id);
      if (visionModel && visionModel.length > 0) {
        localStorage.setItem(visionModelKey, visionModel);
      } else {
        localStorage.removeItem(visionModelKey);
      }
    } catch {
      // Ignore storage errors.
    }
  }

  /** Reads stored providers and models for a conversation id, with chat-provider fallbacks. */
  loadConversationLlmFromStorage(
    convId: number,
    isProviderId: (value: string) => value is LlmProviderId,
  ): AiChatConversationLlmStorage {
    let chatProvider: LlmProviderId | null = null;
    let financeProvider: LlmProviderId | null = null;
    let visionProvider: LlmProviderId | null = null;
    let model: string | null = null;
    let financeModel: string | null = null;
    let visionModel: string | null = null;
    try {
      const storedChatProvider = localStorage.getItem(
        AiChatConversationFacadeService.getConvProviderKey(convId),
      );
      if (storedChatProvider !== null && isProviderId(storedChatProvider)) {
        chatProvider = storedChatProvider;
      }
      const storedFinanceProvider = localStorage.getItem(
        AiChatConversationFacadeService.getConvFinanceProviderKey(convId),
      );
      if (
        storedFinanceProvider !== null &&
        isProviderId(storedFinanceProvider)
      ) {
        financeProvider = storedFinanceProvider;
      } else if (chatProvider !== null) {
        financeProvider = chatProvider;
      }
      const storedVisionProvider = localStorage.getItem(
        AiChatConversationFacadeService.getConvVisionProviderKey(convId),
      );
      if (storedVisionProvider !== null && isProviderId(storedVisionProvider)) {
        visionProvider = storedVisionProvider;
      } else if (chatProvider !== null) {
        visionProvider = chatProvider;
      }
      const storedModel = localStorage.getItem(
        AiChatConversationFacadeService.getConvModelKey(convId),
      );
      if (storedModel !== null) {
        model = storedModel.length > 0 ? storedModel : null;
      }
      const storedFinanceModel = localStorage.getItem(
        AiChatConversationFacadeService.getConvFinanceModelKey(convId),
      );
      if (storedFinanceModel !== null) {
        financeModel =
          storedFinanceModel.length > 0 ? storedFinanceModel : null;
      }
      const storedVisionModel = localStorage.getItem(
        AiChatConversationFacadeService.getConvVisionModelKey(convId),
      );
      if (storedVisionModel !== null) {
        visionModel = storedVisionModel.length > 0 ? storedVisionModel : null;
      }
    } catch {
      // Ignore storage errors.
    }
    return {
      chatProvider,
      financeProvider,
      visionProvider,
      model,
      financeModel,
      visionModel,
    };
  }

  /** Schedules a debounced save of draft text for the given symbol. */
  scheduleDraftSave(symbol: string | null, text: string): void {
    if (this.draftSaveTimeout !== null) {
      clearTimeout(this.draftSaveTimeout);
    }
    this.draftSaveTimeout = setTimeout(() => {
      this.draftSaveTimeout = null;
      if (symbol !== null) {
        this.saveDraft(symbol, text);
      }
    }, 300);
  }

  /** Clears any pending debounced draft save timer. */
  cancelScheduledDraftSave(): void {
    if (this.draftSaveTimeout !== null) {
      clearTimeout(this.draftSaveTimeout);
      this.draftSaveTimeout = null;
    }
  }

  /** True when a new conversation cannot be started for the symbol. */
  newConversationDisabled(
    creatingConversation: boolean,
    conversations: Conversation[],
    symbol: string,
  ): boolean {
    const hasConversationForSymbol = conversations.some(
      (c) => c.symbol === symbol,
    );
    return creatingConversation || hasConversationForSymbol;
  }

  /** Returns the new-conversation button label for the symbol and existing list. */
  newConversationTitle(conversations: Conversation[], symbol: string): string {
    if (conversations.some((c) => c.symbol === symbol)) {
      return `A conversation for ${symbol} already exists. Change symbol in the main window to start a conversation for another symbol.`;
    }
    return `Start a conversation for ${symbol}`;
  }

  /** True when the symbol appears in the watchlist items. */
  isConversationSymbolInWatchlist(
    symbol: string,
    watchlistItems: WatchlistItem[],
  ): boolean {
    return watchlistItems.some((item) => item.symbol === symbol);
  }

  /** Builds a detail selection for the symbol, preferring the current exchange when present. */
  resolveDetailSelectionForSymbol(
    symbol: string,
    watchlistItems: WatchlistItem[],
    currentExchangeId: number | undefined,
  ): DetailSelection | null {
    const items = watchlistItems.filter((item) => item.symbol === symbol);
    if (items.length === 0) {
      return null;
    }
    const preferred =
      currentExchangeId != null
        ? items.find((item) => item.exchange_id === currentExchangeId)
        : undefined;
    const item = preferred ?? items[0];
    return {
      symbol: item.symbol,
      exchangeId: item.exchange_id,
      exchange: item.exchange,
      marketType: normalizeMarketType(item.market_type),
    };
  }

  private static getRequestPlanKey(symbol: string): string {
    return AI_CHAT_REQUEST_PLAN_STORAGE_PREFIX + symbol;
  }

  private static getRequestPatternRecoKey(symbol: string): string {
    return (
      AI_CHAT_REQUEST_PATTERN_RECO_STORAGE_PREFIX + symbol
    );
  }

  private static getRequestRichPatternExportKey(symbol: string): string {
    return (
      AI_CHAT_REQUEST_RICH_PATTERN_EXPORT_STORAGE_PREFIX +
      symbol
    );
  }

  private static getRequestPatternIllustrationKey(symbol: string): string {
    return (
      AI_CHAT_REQUEST_PATTERN_ILLUSTRATION_STORAGE_PREFIX +
      symbol
    );
  }

  private static getConvProviderKey(id: number): string {
    return `${AI_CHAT_CONV_PROVIDER_STORAGE_PREFIX}${id}`;
  }

  private static getConvFinanceProviderKey(id: number): string {
    return `${AI_CHAT_CONV_FINANCE_PROVIDER_STORAGE_PREFIX}${id}`;
  }

  private static getConvVisionProviderKey(id: number): string {
    return `${AI_CHAT_CONV_VISION_PROVIDER_STORAGE_PREFIX}${id}`;
  }

  private static getConvModelKey(id: number): string {
    return `${AI_CHAT_CONV_MODEL_STORAGE_PREFIX}${id}`;
  }

  private static getConvFinanceModelKey(id: number): string {
    return `${AI_CHAT_CONV_FINANCE_MODEL_STORAGE_PREFIX}${id}`;
  }

  private static getConvVisionModelKey(id: number): string {
    return `${AI_CHAT_CONV_VISION_MODEL_STORAGE_PREFIX}${id}`;
  }
}
