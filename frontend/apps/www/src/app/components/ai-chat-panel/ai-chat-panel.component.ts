// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  HostListener,
  inject,
  input,
  output,
  signal,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import {
  LlmPreferenceService,
  type LlmProviderId,
  type LlmRole,
} from '../../core/ai/llm-preference.service';
import {
  AI_CHAT_PROVIDER_GROUPS,
  formatLlmProviderLabel,
  llmProviderLogoSrc,
} from '../../core/constants/llm-providers.constants';
import {
  isModelRecommendedForRole,
  isVisionModel,
  modelOptionToneClass as resolveModelOptionToneClass,
  type LlmModelOption,
  type LlmModelRole,
} from '../../core/constants/llm-models.constants';
import {
  ConversationService,
  conversationPersistErrorMessage,
  type Conversation,
  type ConversationMessage,
  type PatternScreenshotPayload,
} from '../../core/ai/conversation.service';
import {
  type PatternScreenshotDownloadContext,
  type PatternScreenshotArtifactKind,
} from '../../core/pattern/pattern-screenshot-payload.util';
import {
  TradingPlanService,
  type TradingPlan,
} from '../../core/pattern/trading-plan.service';
import {
  RecognizedPatternService,
  type RecognizedPattern,
} from '../../core/pattern/recognized-pattern.service';
import { ChartSelectionService } from '../../core/chart/load/chart-selection.service';
import { WatchlistService } from '../../core/market/watchlist.service';
import { CenterSectionsLayoutService } from '../../core/shell/center-sections-layout.service';
import { ChartIntervalService } from '../../core/chart/load/chart-interval.service';
import type { LlmStreamStatus } from '../../core/ai/llm-chat.service';
import { AiChatSendOrchestratorService } from '../../core/ai/ai-chat-send-orchestrator.service';
import { AiChatPatternScreenshotPresenterService } from '../../core/ai/ai-chat-pattern-screenshot-presenter.service';
import { AiChatConversationFacadeService } from '../../core/ai/ai-chat-conversation-facade.service';
import {
  AiChatModelSelectionFacadeService,
  type AiChatModelSelectionMutators,
  type AiChatModelSelectionState,
} from '../../core/ai/ai-chat-model-selection-facade.service';
import {
  humanizeChatStreamPhase,
  normalizeStreamBlockPhase,
  parseChatMessageContentSections,
  parseChatMessageSectionTitle,
  formatPhaseModelLabel,
  providerDisplayLabel,
} from '../../core/ai/ai-chat-stream.util';
import {
  formatPhaseTokenLabel,
  formatModelSelectHint,
} from '../../core/ai/model-select-hint.util';
import { PrecomputeConfigService } from '../../core/shell/precompute-config.service';
import {
  ScreenshotService,
  type ScreenshotImage,
} from '../../core/shell/screenshot.service';
import { ScreenshotCrossWindowService } from '../../core/shell/screenshot-cross-window.service';
import { ChatConversationExportService } from '../../core/ai/chat-conversation-export.service';
import { triggerBlobDownload } from '../../core/pattern/pattern-download.util';
import { ScreenshotListUiService } from '../../core/shell/screenshot-list-ui.service';
import { ImagePreviewService } from '../../core/shell/image-preview.service';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from '../modal/modal.component';
import { TopbarBrandComponent } from '../topbar-brand/topbar-brand.component';
import { CHART_INTERVAL_OPTIONS } from '../chart-interval-toolbar/chart-interval-toolbar.component';
import { HorizontalWheelScrollDirective } from './horizontal-wheel-scroll.directive';
import { ChatMessageBodyComponent } from '../chat-message-body/chat-message-body.component';
import { AiChatConversationsSidebarComponent } from './ai-chat-conversations-sidebar/ai-chat-conversations-sidebar.component';
import { AiChatSavedPlansSectionComponent } from './ai-chat-saved-plans-section/ai-chat-saved-plans-section.component';
import { AiChatSavedPatternsSectionComponent } from './ai-chat-saved-patterns-section/ai-chat-saved-patterns-section.component';
import { AiChatInputBarComponent } from './ai-chat-input-bar/ai-chat-input-bar.component';
import { trimChatMessageLeading } from '../../core/ai/chat-message-format.util';
import { LlmSettingsModalService } from '../../core/ai/llm-settings-modal.service';
import { PrecomputeConfigModalService } from '../../core/shell/precompute-config-modal.service';
import { CssVarsDirective } from '../../core/directives/css-vars.directive';
import { AssetIconComponent } from '../asset-icon/asset-icon.component';
import { symbolToBase } from '../../core/market/asset-name.util';

export enum Sentiment {
  Neutral = 'neutral',
  Bullish = 'bullish',
  Bearish = 'bearish',
}

/** AiChatPanelComponent — public API. */
@Component({
  selector: 'app-ai-chat-panel',
  standalone: true,
  imports: [
    ModalComponent,
    TopbarBrandComponent,
    HorizontalWheelScrollDirective,
    ChatMessageBodyComponent,
    AiChatConversationsSidebarComponent,
    AiChatSavedPlansSectionComponent,
    AiChatSavedPatternsSectionComponent,
    AiChatInputBarComponent,
    AssetIconComponent,
    CssVarsDirective,
    FormsModule,
  ],
  templateUrl: './ai-chat-panel.component.html',
  styleUrl: './ai-chat-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class AiChatPanelComponent implements AfterViewInit {
  readonly isOpen = input.required<boolean>();
  /** When true, used as the only content of a popup window: no backdrop, close = close window. */
  readonly standaloneWindow = input<boolean>(false);
  /** When true, the other window has the screenshot modal open; disable the capture button. */
  readonly screenshotCaptureDisabled = input<boolean>(false);
  readonly closed = output<void>();
  /** Emitted when the screenshot capture (camera) button is clicked; parent can open the screenshot modal. */
  readonly screenshotCaptureClick = output<void>();

  protected readonly llmPreference = inject(LlmPreferenceService);
  private readonly conversationService = inject(ConversationService);
  private readonly tradingPlanService = inject(TradingPlanService);
  private readonly recognizedPatternService = inject(RecognizedPatternService);
  private readonly chartSelection = inject(ChartSelectionService);
  private readonly watchlistService = inject(WatchlistService);
  protected readonly chartInterval = inject(ChartIntervalService);
  private readonly centerSectionsLayout = inject(CenterSectionsLayoutService);
  protected readonly precomputeConfigService = inject(PrecomputeConfigService);
  protected readonly screenshotService = inject(ScreenshotService);
  private readonly screenshotCrossWindow = inject(ScreenshotCrossWindowService);
  private readonly screenshotListUi = inject(ScreenshotListUiService);
  private readonly imagePreview = inject(ImagePreviewService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly sendOrchestrator = inject(AiChatSendOrchestratorService);
  private readonly patternScreenshotPresenter = inject(
    AiChatPatternScreenshotPresenterService,
  );
  private readonly conversationFacade = inject(AiChatConversationFacadeService);
  private readonly modelSelection = inject(AiChatModelSelectionFacadeService);
  private readonly chatConversationExport = inject(
    ChatConversationExportService,
  );
  private readonly llmSettingsModal = inject(LlmSettingsModalService);
  private readonly precomputeConfigModal = inject(PrecomputeConfigModalService);

  protected readonly Sentiment = Sentiment;
  protected readonly conversations = signal<Conversation[]>([]);
  protected readonly selectedConversation = signal<Conversation | null>(null);
  protected readonly conversationsLoading = signal(false);
  protected readonly creatingConversation = signal(false);
  protected readonly sending = signal(false);
  protected readonly showDeleteConfirm = signal(false);
  protected readonly precomputeConfig = computed(() =>
    this.precomputeConfigService.getConfig(this.chartInterval.interval()),
  );
  protected readonly conversationToDelete = signal<Conversation | null>(null);
  protected readonly plans = signal<TradingPlan[]>([]);
  protected readonly plansLoading = signal(false);
  protected readonly plansSectionExpanded = signal(true);
  protected readonly collapsedPlanIds = signal<ReadonlySet<number>>(new Set());
  protected readonly planToDelete = signal<TradingPlan | null>(null);
  protected readonly showDeletePlanConfirm = signal(false);
  protected readonly recognizedPatterns = signal<RecognizedPattern[]>([]);
  protected readonly patternsLoading = signal(false);
  protected readonly patternsSectionExpanded = signal(true);
  protected readonly collapsedPatternIds = signal<ReadonlySet<number>>(
    new Set(),
  );
  protected readonly patternToDelete = signal<RecognizedPattern | null>(null);
  protected readonly showDeletePatternConfirm = signal(false);
  protected readonly inputText = signal('');
  /** Screenshots attached to the next message (user adds via + menu); sent only with that send. */
  protected readonly messageAttachments = signal<ScreenshotImage[]>([]);
  /** Object URLs for message attachment thumbnails; kept in sync with messageAttachments, revoked on change/destroy. */
  protected readonly messageAttachmentUrls = signal<
    { label: string; url: string }[]
  >([]);
  /** Accumulated content while streaming; cleared when send starts and when done. */
  protected readonly streamingContent = signal('');
  /** Current LLM phase and model when streaming (vision, chat, finance); cleared when done. */
  protected readonly streamingPhaseModel = signal<LlmStreamStatus | null>(null);
  /** Ordered stream status steps for current in-flight assistant turn. */
  protected readonly streamingPhaseTrace = signal<LlmStreamStatus[]>([]);
  /** Ordered stream phases with current state (thinking/answered). */
  protected readonly streamingPhaseFlow = signal<
    Array<{
      phase: string;
      model: string;
      provider?: string;
      state: 'thinking' | 'answered';
      inputTokens?: number;
      usageInputTokens?: number;
    }>
  >([]);
  protected readonly streamingBlocks = signal<
    Array<{ phase: string; model: string; provider?: string; content: string }>
  >([]);
  protected readonly showScreenshotList = signal(false);
  /** When true, the conversations sidebar is collapsed (hidden). */
  protected readonly conversationsSidebarCollapsed = signal(false);
  private readonly conversationsDrawerCompact = signal(false);
  /** When true, provider/model selects are shown in the compact header. */
  protected readonly headerModelsExpanded = signal(false);
  /** Last error message to show (load, stream, or persist failure); cleared on open or send. */
  protected readonly errorMessage = signal<string | null>(null);
  /** Shown in the model select when the provider model list failed to load. */
  protected readonly providerModelsError = signal<string | null>(null);
  /** When true, next send requests a trading plan; backend adds plan instruction and reply is marked hasPlan. */
  protected readonly requestPlanForNextSend = signal(false);
  /** When true, next send requests pattern recognition on current Pattern reco chart section. */
  protected readonly requestPatternRecoForNextSend = signal(false);
  /** When true, next pattern reco turn also builds a rich SVG annotated chart image. */
  protected readonly requestRichPatternExportForNextSend = signal(false);
  /** When true, next pattern reco turn requests backend AI goal3 illustration. */
  protected readonly requestPatternIllustrationForNextSend = signal(false);
  /** True while capturing Pattern reco chart before send. */
  protected readonly patternRecoCapturing = signal(false);
  /** True while send prep (e.g. pattern reco capture) runs before the stream starts. */
  protected readonly sendPreparing = signal(false);
  /** Pattern screenshots captured during the in-flight turn; attached on complete/stop only. */
  protected readonly chatCanScrollUp = signal(false);
  protected readonly chatCanScrollDown = signal(false);
  protected readonly chatExportInProgress = signal(false);
  protected readonly chatScrollControlsVisible = computed(
    () => this.chatCanScrollUp() || this.chatCanScrollDown(),
  );
  protected readonly chatExportVisible = computed(
    () => (this.selectedConversation()?.messages.length ?? 0) > 0,
  );
  protected readonly chatExportEnabled = computed(
    () =>
      this.chatExportVisible() &&
      !this.sending() &&
      !this.sendPreparing() &&
      !this.chatExportInProgress(),
  );
  /** True when a Pattern reco section exists in the chart layout. */
  protected readonly patternRecoSectionAvailable = computed(() =>
    this.centerSectionsLayout.hasPatternRecoSection(),
  );
  /** When true, availability refresh must not override the user's provider choice per role. */
  private userPinnedRoleProviders: Partial<Record<LlmRole, boolean>> = {};
  /** Conversation id whose LLM prefs were last applied from storage/API. */
  private lastConversationLlmAppliedId: number | null = null;
  private panelWasOpen = false;
  /**
   * User-indicated sentiment for the next message; hint for the model, not compulsory.
   * When neither bullish nor bearish is selected, sentiment is treated as neutral.
   */
  protected readonly userSentiment = signal<Sentiment | null>(null);
  protected readonly providerGroups = AI_CHAT_PROVIDER_GROUPS;
  protected readonly modelsLoading = this.modelSelection.modelsLoading;
  protected readonly providerModelsSource =
    this.modelSelection.providerModelsSource;
  protected readonly providerAvailability =
    this.modelSelection.providerAvailability;

  protected readonly illustrationAvailable = computed(() =>
    this.modelSelection.isIllustrationAvailable(),
  );

  protected readonly illustrationServiceLabel =
    this.modelSelection.illustrationServiceLabel;

  protected providerLabel(id: LlmProviderId): string {
    return formatLlmProviderLabel(id);
  }

  protected providerLogoSrc(id: LlmProviderId): string {
    return llmProviderLogoSrc(id);
  }

  /** True when credentials exist (local BYOK or server env); not tied to model list load. */
  protected isProviderConfigured(id: LlmProviderId): boolean {
    return this.modelSelection.isProviderConfigured(
      id,
      this.providerAvailability(),
    );
  }

  protected providerSelectLabel(id: LlmProviderId): string {
    if (this.isProviderConfigured(id)) {
      return this.providerLabel(id);
    }
    return `${this.providerLabel(id)} (setup needed)`;
  }

  protected readonly chatModelSelectOptions = computed(() =>
    this.modelSelection.modelOptionsForProvider(this.currentChatProvider()),
  );

  protected readonly selectedChatModelId = computed(() =>
    this.modelSelection.selectedModelFromOptions(
      this.chatModelSelectOptions(),
      this.currentModel(),
    ),
  );

  protected readonly selectedFinanceModelId = computed(() =>
    this.modelSelection.selectedModelFromOptions(
      this.financeModelSelectOptions(),
      this.currentFinanceModel(),
    ),
  );

  protected readonly selectedVisionModelId = computed(() =>
    this.modelSelection.selectedModelFromOptions(
      this.visionModelSelectOptions(),
      this.currentVisionModel(),
    ),
  );

  protected readonly financeModelSelectOptions = computed(() =>
    this.modelSelection.modelOptionsForProvider(this.currentFinanceProvider()),
  );

  protected readonly visionModelSelectOptions = computed(() =>
    this.modelSelection.visionModelOptionsForProvider(
      this.currentVisionProvider(),
    ),
  );

  protected readonly hasVisionModels = computed(
    () => this.visionModelSelectOptions().length > 0,
  );

  protected isModelRecommended(
    role: LlmModelRole,
    option: LlmModelOption,
  ): boolean {
    return isModelRecommendedForRole(option, role);
  }

  protected modelOptionToneClass(
    role: LlmModelRole,
    option: LlmModelOption,
  ): string | null {
    return resolveModelOptionToneClass(option, role);
  }

  protected modelSelectHint(
    role: LlmModelRole,
    options: LlmModelOption[],
    modelId: string,
  ): string | null {
    const id = modelId.trim();
    if (!id) {
      return null;
    }
    const option = options.find((opt) => opt.id === id);
    if (!option) {
      return null;
    }
    return formatModelSelectHint(role, option);
  }

  /** Symbol to show in empty-state hint (current chart selection or default). */
  protected readonly currentSymbolForHint = computed(
    () => this.chartSelection.selection()?.symbol ?? 'BTCUSDT',
  );

  protected readonly hintCacheBase = computed(() =>
    symbolToBase(this.currentSymbolForHint()),
  );

  protected readonly conversationMatchesChart = computed(() => {
    const conv = this.selectedConversation();
    const chartSymbol = this.chartSelection.selection()?.symbol;
    return !!conv && !!chartSymbol && conv.symbol === chartSymbol;
  });
  /** Display label for current chart interval (e.g. "1h", "D") for popup header. */
  protected readonly intervalLabel = computed(() => {
    const value = this.chartInterval.interval();
    const opt = CHART_INTERVAL_OPTIONS.find((o) => o.value === value);
    return opt?.label ?? value;
  });

  protected readonly sentimentOptions: ReadonlyArray<{
    value: Sentiment;
    label: string;
  }> = [
    { value: Sentiment.Bearish, label: 'Bearish' },
    { value: Sentiment.Bullish, label: 'Bullish' },
  ];
  /** Thumbnail list for screenshot list view; URLs must be revoked when closing. */
  protected readonly screenshotListItems = signal<
    { label: string; url: string }[]
  >([]);
  /** True while the user is dragging the screenshot thumb list horizontally. */
  protected readonly screenshotListDragging = signal(false);

  /** Stored images count for badge and conditions. */
  protected readonly storedImagesCount = computed(
    () => this.screenshotService.storedImages().length,
  );

  /** True when message attachments include any of the current stored screenshots (click will remove them). */
  protected readonly hasCurrentScreenshotsInMessage = computed(() => {
    const stored = this.screenshotService.storedImages();
    const storedLabels = new Set(stored.map((i) => i.label));
    return this.messageAttachments().some((a) => storedLabels.has(a.label));
  });

  private screenshotListObjectUrls: string[] = [];
  /** Last revision used to build thumbnail object URLs. */
  private lastThumbnailRevision = 0;
  /** Cache of current list for URL reuse in effect; do not read screenshotListItems() inside effect to avoid loop. */
  private screenshotListItemsCache: { label: string; url: string }[] = [];
  private screenshotListDragStartX = 0;
  private screenshotListDragScrollLeft = 0;
  private screenshotListScrollEl: HTMLUListElement | null = null;
  /** True after the user moved the list by drag; used to suppress thumb click (preview) when releasing after a drag. */
  private screenshotListDidDrag = false;

  private conversationPersistTimer: ReturnType<typeof setTimeout> | null = null;

  /** Per-role provider and model used for the current panel selection. */
  protected readonly currentFinanceProvider = signal<LlmProviderId>(
    this.llmPreference.getRoleProvider('finance'),
  );
  protected readonly currentChatProvider = signal<LlmProviderId>(
    this.llmPreference.getRoleProvider('chat'),
  );
  protected readonly currentVisionProvider = signal<LlmProviderId>(
    this.llmPreference.getRoleProvider('vision'),
  );
  protected readonly currentModel = signal<string | null>(
    this.llmPreference.getRoleModel('chat'),
  );
  protected readonly currentFinanceModel = signal<string | null>(
    this.llmPreference.getRoleModel('finance'),
  );
  protected readonly currentVisionModel = signal<string | null>(
    this.llmPreference.getRoleModel('vision'),
  );

  protected readonly llmRoleStacks = computed(() => [
    {
      id: 'finance' as const,
      title: 'Finance',
      ariaLabel: 'Finance LLM',
      currentProvider: this.currentFinanceProvider(),
      selectedModelId: this.selectedFinanceModelId(),
      options: this.financeModelSelectOptions(),
      showModelSelect: true,
    },
    {
      id: 'chat' as const,
      title: 'Chat',
      ariaLabel: 'Chat LLM',
      currentProvider: this.currentChatProvider(),
      selectedModelId: this.selectedChatModelId(),
      options: this.chatModelSelectOptions(),
      showModelSelect: true,
    },
    {
      id: 'vision' as const,
      title: 'Vision',
      ariaLabel: 'Vision LLM',
      currentProvider: this.currentVisionProvider(),
      selectedModelId: this.selectedVisionModelId(),
      options: this.visionModelSelectOptions(),
      showModelSelect: this.hasVisionModels(),
    },
  ]);

  protected readonly useCloudModelSelect = computed(
    () => this.chatModelSelectOptions().length > 0,
  );
  protected readonly cloudModelSelectOptions = this.chatModelSelectOptions;
  protected readonly cloudFinanceModelSelectOptions =
    this.financeModelSelectOptions;
  protected readonly cloudVisionModelSelectOptions =
    this.visionModelSelectOptions;
  protected readonly cloudModelsLoading = this.modelsLoading;

  @ViewChild('chatScroll') private readonly chatScrollRef:
    | ElementRef<HTMLElement>
    | undefined;
  @ViewChild('chatMessages') private readonly chatMessagesRef:
    | ElementRef<HTMLElement>
    | undefined;
  @ViewChild('chatScrollAnchor') private readonly chatScrollAnchorRef:
    | ElementRef<HTMLElement>
    | undefined;
  @ViewChild('screenshotThumbList') private readonly screenshotThumbListRef:
    | ElementRef<HTMLUListElement>
    | undefined;

  private messageAttachmentUrlList: { label: string; url: string }[] = [];
  /** Symbol whose draft we are currently editing; used to save/load per conversation. */
  private currentDraftSymbol: string | null = null;
  /** Prevents parallel auto-create for the same symbol when list loads overlap. */
  private ensureCreateSymbol: string | null = null;
  /** When chart symbol changes during an active stream, sync after send completes. */
  private pendingSymbolSync = false;
  private chatScrollRafId: number | null = null;
  private chatScrollCoalesceTimer: ReturnType<typeof setTimeout> | null = null;
  /** When true, new content (phases, images) keeps the viewport at the bottom. */
  private chatFollowStream = true;
  private chatMessagesResizeObserver: ResizeObserver | null = null;
  private chatMessagesObserverTarget: HTMLElement | null = null;
  private lastChatMessagesHeight = 0;

  /** Constructs the instance. */
  constructor() {
    let llmSettingsWasOpen = false;
    effect(() => {
      const open = this.llmSettingsModal.isOpen();
      if (llmSettingsWasOpen && !open) {
        this.onLlmSettingsClosed();
      }
      llmSettingsWasOpen = open;
    });
    effect(() => {
      const chatId = this.selectedChatModelId();
      const financeId = this.selectedFinanceModelId();
      const visionId = this.selectedVisionModelId();
      if (chatId.length > 0 && this.currentModel() !== chatId) {
        this.currentModel.set(chatId);
        this.llmPreference.setRoleModel('chat', chatId);
      }
      if (financeId.length > 0 && this.currentFinanceModel() !== financeId) {
        this.currentFinanceModel.set(financeId);
        this.llmPreference.setRoleModel('finance', financeId);
      }
      if (this.hasVisionModels()) {
        if (visionId.length > 0 && this.currentVisionModel() !== visionId) {
          this.currentVisionModel.set(visionId);
          this.llmPreference.setRoleModel('vision', visionId);
        }
      } else if (!this.modelsLoading() && this.currentVisionModel() !== null) {
        const providerModels = this.modelSelection.modelOptionsForProvider(
          this.currentVisionProvider(),
        );
        const loadedNonVision =
          providerModels.length > 0 &&
          !providerModels.some((m) => isVisionModel(m));
        if (loadedNonVision) {
          this.currentVisionModel.set(null);
          this.llmPreference.setRoleModel('vision', null);
        }
      }
    });
    effect(() => {
      const open = this.isOpen();
      if (open && !this.panelWasOpen) {
        this.errorMessage.set(null);
        this.loadConversations();
        this.modelSelection.initProviderModels(
          this.modelSelectionState(),
          this.modelSelectionMutators(),
        );
        this.modelSelection.refreshIllustrationService();
        this.modelSelection.refreshProviderAvailability(
          this.modelSelectionState(),
          this.modelSelectionMutators(),
        );
      }
      this.panelWasOpen = open;
    });
    effect(() => {
      if (!this.isOpen()) return;
      const symbol = this.chartSelection.selection()?.symbol;
      if (!symbol) return;
      if (this.sending()) {
        this.pendingSymbolSync = true;
        return;
      }
      this.ensureConversationForCurrentSymbol(this.conversations());
    });
    effect(() => {
      const conv = this.selectedConversation();
      if (!conv) {
        this.lastConversationLlmAppliedId = null;
        this.applyPanelLlmFromPreference();
        return;
      }
      if (conv.id === this.lastConversationLlmAppliedId) {
        return;
      }
      this.lastConversationLlmAppliedId = conv.id;
      this.modelSelection.loadConversationLlm(
        conv,
        this.modelSelectionState(),
        this.modelSelectionMutators(),
      );
    });
    effect(() => {
      if (!this.panelActive()) {
        this.plans.set([]);
        this.recognizedPatterns.set([]);
      }
    });
    effect(() => {
      const conv = this.selectedConversation();
      if (!this.panelActive() || !conv?.symbol) {
        return;
      }
      this.loadPlans(conv.symbol);
    });
    effect(() => {
      const conv = this.selectedConversation();
      if (!this.panelActive() || !conv?.symbol) {
        return;
      }
      this.loadPatterns(conv.symbol);
    });
    effect(() => {
      if (!this.isOpen()) {
        return;
      }
      void this.selectedConversation()?.messages.length;
      const streaming = this.sending();
      void streaming;
      if (streaming) {
        void this.streamingPhaseFlow().length;
        void this.streamingBlocks().length;
      }
      this.scheduleChatScrollToBottom(streaming);
    });
    effect(() => {
      if (!this.isOpen() || !this.selectedConversation()) {
        return;
      }
      queueMicrotask(() => {
        requestAnimationFrame(() => {
          this.ensureChatMessagesResizeObserver();
        });
      });
    });
    effect(() => {
      const conv = this.selectedConversation();
      this.conversationFacade.cancelScheduledDraftSave();
      const prevSymbol = this.currentDraftSymbol;
      if (prevSymbol) {
        this.conversationFacade.saveDraft(prevSymbol, this.inputText());
        this.conversationFacade.saveSendToggles(
          prevSymbol,
          this.currentSendToggles(),
        );
      }
      this.currentDraftSymbol = conv?.symbol ?? null;
      const draft =
        this.currentDraftSymbol !== null
          ? (this.conversationFacade.loadDraft(this.currentDraftSymbol) ?? '')
          : '';
      this.inputText.set(draft);
      if (this.currentDraftSymbol !== null) {
        const toggles = this.conversationFacade.loadSendToggles(
          this.currentDraftSymbol,
          this.patternRecoSectionAvailable(),
        );
        this.requestPlanForNextSend.set(toggles.requestPlan);
        this.requestPatternRecoForNextSend.set(toggles.requestPatternReco);
        this.requestRichPatternExportForNextSend.set(
          toggles.requestRichPatternExport,
        );
        this.requestPatternIllustrationForNextSend.set(
          toggles.requestPatternIllustration,
        );
      } else {
        this.requestPlanForNextSend.set(false);
        this.requestPatternRecoForNextSend.set(false);
        this.requestRichPatternExportForNextSend.set(false);
        this.requestPatternIllustrationForNextSend.set(false);
      }
    });
    effect(() => {
      if (!this.patternRecoSectionAvailable()) {
        if (this.requestPatternRecoForNextSend()) {
          this.requestPatternRecoForNextSend.set(false);
          const sym = this.currentDraftSymbol;
          if (sym) {
            this.conversationFacade.saveSendToggles(
              sym,
              this.currentSendToggles(),
            );
          }
        }
        if (
          this.requestRichPatternExportForNextSend() ||
          this.requestPatternIllustrationForNextSend()
        ) {
          this.requestRichPatternExportForNextSend.set(false);
          this.requestPatternIllustrationForNextSend.set(false);
          const sym = this.currentDraftSymbol;
          if (sym) {
            this.conversationFacade.saveSendToggles(
              sym,
              this.currentSendToggles(),
            );
          }
        }
      }
    });
    if (typeof window !== 'undefined') {
      const compactHeaderMq = window.matchMedia('(min-width: 106.3125rem)');
      const onCompactHeaderExit = (): void => {
        if (compactHeaderMq.matches) {
          this.headerModelsExpanded.set(false);
        }
      };
      compactHeaderMq.addEventListener('change', onCompactHeaderExit);
      this.destroyRef.onDestroy(() =>
        compactHeaderMq.removeEventListener('change', onCompactHeaderExit),
      );

      const drawerMq = window.matchMedia('(max-width: 62rem)');
      const syncConversationsDrawer = (): void => {
        const compact = drawerMq.matches;
        this.conversationsDrawerCompact.set(compact);
        if (compact) {
          this.conversationsSidebarCollapsed.set(true);
        } else {
          this.conversationsSidebarCollapsed.set(false);
        }
      };
      syncConversationsDrawer();
      drawerMq.addEventListener('change', syncConversationsDrawer);
      this.destroyRef.onDestroy(() =>
        drawerMq.removeEventListener('change', syncConversationsDrawer),
      );
    }
    effect(() => {
      const revision = this.screenshotService.storedImagesRevision();
      const count = this.screenshotService.storedImages().length;
      if (revision > 0 && count > 0) {
        this.showScreenshotList.set(true);
      }
    });
    effect(() => {
      void this.screenshotListUi.openRequest();
      if (this.screenshotService.storedImages().length > 0) {
        this.showScreenshotList.set(true);
      }
    });
    effect(() => {
      const revision = this.screenshotService.storedImagesRevision();
      const images = this.screenshotService.storedImages();
      const reCapture = revision !== this.lastThumbnailRevision;
      if (reCapture) {
        this.lastThumbnailRevision = revision;
      }

      const oldItems = this.screenshotListItemsCache;
      const newLabels = new Set(images.map((i) => i.label));
      const toRevoke = oldItems
        .filter((o) => !newLabels.has(o.label) || reCapture)
        .map((o) => o.url);
      toRevoke.forEach((u) => URL.revokeObjectURL(u));
      this.screenshotListObjectUrls = this.screenshotListObjectUrls.filter(
        (u) => !toRevoke.includes(u),
      );
      const oldByLabel = new Map(
        reCapture ? [] : oldItems.map((o) => [o.label, o.url]),
      );
      const items = images.map((i) => {
        const existing = oldByLabel.get(i.label);
        if (existing) return { label: i.label, url: existing };
        const url = URL.createObjectURL(i.blob);
        this.screenshotListObjectUrls.push(url);
        return { label: i.label, url };
      });
      this.screenshotListItemsCache = items;
      this.screenshotListItems.set(items);
    });
    this.destroyRef.onDestroy(() => {
      this.detachChatMessagesResizeObserver();
      if (this.chatScrollRafId !== null) {
        cancelAnimationFrame(this.chatScrollRafId);
        this.chatScrollRafId = null;
      }
      if (this.chatScrollCoalesceTimer !== null) {
        clearTimeout(this.chatScrollCoalesceTimer);
        this.chatScrollCoalesceTimer = null;
      }
      this.revokeScreenshotListUrls();
      for (const { url } of this.messageAttachmentUrlList) {
        URL.revokeObjectURL(url);
      }
      this.messageAttachmentUrlList = [];
      this.conversationFacade.cancelScheduledDraftSave();
    });
  }

  /** Lifecycle: ngAfterViewInit. */
  ngAfterViewInit(): void {
    this.ensureChatMessagesResizeObserver();
  }

  private modelSelectionState(): AiChatModelSelectionState {
    return {
      currentFinanceProvider: () => this.currentFinanceProvider(),
      currentChatProvider: () => this.currentChatProvider(),
      currentVisionProvider: () => this.currentVisionProvider(),
      currentModel: () => this.currentModel(),
      currentFinanceModel: () => this.currentFinanceModel(),
      currentVisionModel: () => this.currentVisionModel(),
      selectedChatModelId: () => this.selectedChatModelId(),
      selectedFinanceModelId: () => this.selectedFinanceModelId(),
      selectedVisionModelId: () => this.selectedVisionModelId(),
      selectedConversation: () => this.selectedConversation(),
      modelsLoading: () => this.modelsLoading(),
      userPinnedRoleProviders: () => this.userPinnedRoleProviders,
    };
  }

  private modelSelectionMutators(): AiChatModelSelectionMutators {
    return {
      setCurrentFinanceProvider: (value) =>
        this.currentFinanceProvider.set(value),
      setCurrentChatProvider: (value) => this.currentChatProvider.set(value),
      setCurrentVisionProvider: (value) =>
        this.currentVisionProvider.set(value),
      setCurrentModel: (value) => this.currentModel.set(value),
      setCurrentFinanceModel: (value) => this.currentFinanceModel.set(value),
      setCurrentVisionModel: (value) => this.currentVisionModel.set(value),
      setErrorMessage: (value) => this.errorMessage.set(value),
      setProviderModelsError: (value) => this.providerModelsError.set(value),
      setUserPinnedRoleProvider: (role, value) => {
        this.userPinnedRoleProviders = {
          ...this.userPinnedRoleProviders,
          [role]: value,
        };
      },
      updateConversations: (updater) => this.conversations.update(updater),
      setSelectedConversation: (value) => this.selectedConversation.set(value),
    };
  }

  private persistConversationLlmSelection(convId: number): void {
    this.modelSelection.persistConversationLlmSelection(
      convId,
      this.modelSelectionState(),
    );
  }

  private persistPanelLlmToPreference(): void {
    this.modelSelection.persistPanelLlmToPreference(this.modelSelectionState());
  }

  private applyPanelLlmFromPreference(): void {
    this.modelSelection.applyPanelLlmFromPreference(
      this.modelSelectionMutators(),
    );
  }

  /** Schedules a debounced save of the current input to the current conversation's draft. */
  protected scheduleDraftSave(): void {
    this.conversationFacade.scheduleDraftSave(
      this.currentDraftSymbol,
      this.inputText(),
    );
  }

  /** Handles escape. */
  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isOpen()) {
      this.emitClose();
    }
  }

  /** Handles backdrop click. */
  onBackdropClick(event: Event): void {
    if (event.target === event.currentTarget) {
      this.emitClose();
    }
  }

  /** Handles panel click. */
  onPanelClick(event: Event): void {
    event.stopPropagation();
  }

  /** Handles panel keydown. */
  onPanelKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') {
      event.stopPropagation();
    }
  }

  /** Handles close. */
  onClose(): void {
    this.emitClose();
  }

  protected onRoleProviderChange(role: LlmRole, provider: string): void {
    if (!this.llmPreference.isProviderId(provider)) {
      this.errorMessage.set('Invalid provider selected.');
      return;
    }
    const current =
      role === 'finance'
        ? this.currentFinanceProvider()
        : role === 'chat'
          ? this.currentChatProvider()
          : this.currentVisionProvider();
    if (provider === current) {
      return;
    }
    const state = this.modelSelectionState();
    const mutators = this.modelSelectionMutators();
    if (role === 'finance') {
      this.modelSelection.selectFinanceProvider(provider, state, mutators);
    } else if (role === 'chat') {
      this.modelSelection.selectChatProvider(provider, state, mutators);
    } else {
      this.modelSelection.selectVisionProvider(provider, state, mutators);
    }
  }

  protected onRoleModelChange(role: LlmRole, value: string): void {
    if (role === 'finance') {
      this.onFinanceModelChange(value);
    } else if (role === 'chat') {
      this.onModelChange(value);
    } else {
      this.onVisionModelChange(value);
    }
  }

  protected roleModelSelectHint(role: LlmRole): string {
    if (role === 'finance') {
      return (
        this.modelSelectHint(
          'finance',
          this.financeModelSelectOptions(),
          this.selectedFinanceModelId(),
        ) ?? ''
      );
    }
    if (role === 'chat') {
      return (
        this.modelSelectHint(
          'chat',
          this.chatModelSelectOptions(),
          this.selectedChatModelId(),
        ) ?? ''
      );
    }
    return (
      this.modelSelectHint(
        'vision',
        this.visionModelSelectOptions(),
        this.selectedVisionModelId(),
      ) ?? ''
    );
  }

  protected onModelChange(value: string): void {
    this.modelSelection.selectChatModel(
      value,
      this.modelSelectionState(),
      this.modelSelectionMutators(),
    );
  }

  protected onFinanceModelChange(value: string): void {
    this.modelSelection.selectFinanceModel(
      value,
      this.modelSelectionState(),
      this.modelSelectionMutators(),
    );
  }

  protected onVisionModelChange(value: string): void {
    this.modelSelection.selectVisionModel(
      value,
      this.modelSelectionState(),
      this.modelSelectionMutators(),
    );
  }

  protected modelSelectEmptyLabel(): string {
    if (this.modelsLoading()) {
      return 'Loading models…';
    }
    if (this.providerModelsError()) {
      return 'Setup required — LLM Settings';
    }
    return 'No models loaded';
  }

  protected modelPlaceholder(): string {
    if (this.chatModelSelectOptions().length === 0) {
      return this.modelSelectEmptyLabel();
    }
    return 'Select model';
  }

  protected openLlmSettings(): void {
    this.llmSettingsModal.open();
  }

  protected onLlmSettingsClosed(): void {
    this.modelSelection.refreshIllustrationService();
    this.modelSelection.refreshProviderAvailability(
      this.modelSelectionState(),
      this.modelSelectionMutators(),
    );
    this.modelSelection.loadProviderModels(
      this.currentChatProvider(),
      true,
      this.modelSelectionState(),
      this.modelSelectionMutators(),
    );
    this.modelSelection.loadProviderModels(
      this.currentFinanceProvider(),
      true,
      this.modelSelectionState(),
      this.modelSelectionMutators(),
    );
    this.modelSelection.loadProviderModels(
      this.currentVisionProvider(),
      true,
      this.modelSelectionState(),
      this.modelSelectionMutators(),
    );
  }

  protected onCloudModelSelectChange(value: string): void {
    this.onModelChange(value);
  }

  protected onCloudFinanceModelSelectChange(value: string): void {
    this.onFinanceModelChange(value);
  }

  protected onCloudVisionModelSelectChange(value: string): void {
    this.onVisionModelChange(value);
  }

  private persistAppendedMessage(
    convId: number,
    message: ConversationMessage,
    fallbackError: string,
  ): void {
    this.conversationService.persistMessage(convId, message, {
      provider: this.currentChatProvider(),
      model: this.currentModel() ?? undefined,
      fallbackError,
      onError: (msg) => this.errorMessage.set(msg),
    });
  }

  protected loadConversations(): void {
    this.conversationsLoading.set(true);
    this.conversationService.list().subscribe({
      next: (res) => {
        this.conversations.set(res.conversations);
        this.conversationsLoading.set(false);
        this.ensureConversationForCurrentSymbol(res.conversations);
      },
      error: () => {
        this.conversationsLoading.set(false);
        this.errorMessage.set(
          'Could not load conversations. Check that the backend is running.',
        );
      },
    });
  }

  /**
   * If the current chart symbol has a conversation, select it; otherwise create one and select it.
   */
  private ensureConversationForCurrentSymbol(list: Conversation[]): void {
    const symbol = this.chartSelection.selection()?.symbol ?? 'BTCUSDT';
    const existing = list.find((c) => c.symbol === symbol);
    if (existing) {
      this.ensureCreateSymbol = null;
      this.selectedConversation.set(existing);
      return;
    }
    if (this.ensureCreateSymbol === symbol) {
      return;
    }
    this.ensureCreateSymbol = symbol;
    this.conversationService
      .create(
        symbol,
        [],
        this.currentChatProvider(),
        this.currentModel() ?? undefined,
      )
      .subscribe({
        next: (created) => {
          this.ensureCreateSymbol = null;
          const provider = this.currentChatProvider();
          const chatModel = this.selectedChatModelId();
          this.persistConversationLlmSelection(created.id);
          const enriched: Conversation = {
            ...created,
            provider,
            model: chatModel.length > 0 ? chatModel : undefined,
          };
          this.conversations.update((convList) => {
            const idx = convList.findIndex((c) => c.id === enriched.id);
            if (idx >= 0) {
              const next = [...convList];
              next[idx] = enriched;
              return next;
            }
            return [enriched, ...convList];
          });
          this.selectedConversation.set(enriched);
        },
        error: () => {
          this.ensureCreateSymbol = null;
          this.errorMessage.set(
            'Could not create a conversation for this pair. Try again.',
          );
        },
      });
  }

  protected newConversationDisabled(): boolean {
    const symbol = this.chartSelection.selection()?.symbol ?? 'BTCUSDT';
    return this.conversationFacade.newConversationDisabled(
      this.creatingConversation(),
      this.conversations(),
      symbol,
    );
  }

  protected newConversationTitle(): string {
    const symbol = this.chartSelection.selection()?.symbol ?? 'BTCUSDT';
    return this.conversationFacade.newConversationTitle(
      this.conversations(),
      symbol,
    );
  }

  protected onNewConversation(): void {
    const sel = this.chartSelection.selection();
    const symbol = sel?.symbol ?? 'BTCUSDT';
    this.creatingConversation.set(true);
    this.conversationService
      .create(
        symbol,
        [],
        this.currentChatProvider(),
        this.currentModel() ?? undefined,
      )
      .subscribe({
        next: (created) => {
          const provider = this.currentChatProvider();
          const chatModel = this.selectedChatModelId();
          this.persistConversationLlmSelection(created.id);
          const enriched: Conversation = {
            ...created,
            provider,
            model: chatModel.length > 0 ? chatModel : undefined,
          };
          this.conversations.update((list) => {
            const idx = list.findIndex((c) => c.id === created.id);
            if (idx >= 0) {
              const next = [...list];
              next[idx] = enriched;
              return next;
            }
            return [enriched, ...list];
          });
          this.lastConversationLlmAppliedId = enriched.id;
          this.selectedConversation.set(enriched);
          this.creatingConversation.set(false);
        },
        error: () => this.creatingConversation.set(false),
      });
  }

  protected selectConversation(conv: Conversation): void {
    const selection = this.conversationFacade.resolveDetailSelectionForSymbol(
      conv.symbol,
      this.watchlistService.currentListItems(),
      this.chartSelection.selection()?.exchangeId,
    );
    if (!selection) {
      this.errorMessage.set(
        `Add ${conv.symbol} to the watchlist to open this conversation.`,
      );
      return;
    }
    this.errorMessage.set(null);
    const current = this.chartSelection.selection();
    if (
      current?.symbol === selection.symbol &&
      current.exchangeId === selection.exchangeId
    ) {
      this.selectedConversation.set(conv);
    } else {
      this.chartSelection.setSelection(selection);
    }
    if (this.conversationsDrawerCompact()) {
      this.conversationsSidebarCollapsed.set(true);
    }
  }

  private persistCurrentSendToggles(symbol: string): void {
    this.conversationFacade.saveSendToggles(symbol, this.currentSendToggles());
  }

  private currentSendToggles() {
    return {
      requestPlan: this.requestPlanForNextSend(),
      requestPatternReco: this.requestPatternRecoForNextSend(),
      requestRichPatternExport: this.requestRichPatternExportForNextSend(),
      requestPatternIllustration: this.requestPatternIllustrationForNextSend(),
    };
  }

  private flushPendingSymbolSync(): void {
    if (!this.pendingSymbolSync) {
      return;
    }
    this.pendingSymbolSync = false;
    if (!this.isOpen()) {
      return;
    }
    const symbol = this.chartSelection.selection()?.symbol;
    if (!symbol) {
      return;
    }
    this.ensureConversationForCurrentSymbol(this.conversations());
  }

  protected requestDeleteConversation(conv: Conversation): void {
    this.conversationToDelete.set(conv);
    this.showDeleteConfirm.set(true);
  }

  protected cancelDelete(): void {
    this.showDeleteConfirm.set(false);
    this.conversationToDelete.set(null);
  }

  protected confirmDelete(): void {
    const conv = this.conversationToDelete();
    if (!conv) {
      this.cancelDelete();
      return;
    }
    const id = conv.id;
    this.persistPanelLlmToPreference();
    this.conversationService.delete(id).subscribe({
      next: () => {
        this.conversations.update((list) => list.filter((c) => c.id !== id));
        if (this.selectedConversation()?.id === id) {
          this.selectedConversation.set(null);
        }
        this.cancelDelete();
      },
      error: () => this.cancelDelete(),
    });
  }

  protected loadPlans(symbol: string): void {
    this.plansLoading.set(true);
    this.tradingPlanService.list(symbol).subscribe({
      next: (res) => {
        this.plans.set(res.trading_plans);
        this.collapsedPlanIds.update((collapsed) => {
          const validIds = new Set(res.trading_plans.map((plan) => plan.id));
          const next = new Set<number>();
          for (const id of collapsed) {
            if (validIds.has(id)) {
              next.add(id);
            }
          }
          return next;
        });
        this.plansLoading.set(false);
      },
      error: () => {
        this.plansLoading.set(false);
        this.errorMessage.set('Could not load saved trading plans.');
      },
    });
  }

  protected togglePlansSection(): void {
    this.plansSectionExpanded.update((expanded) => !expanded);
  }

  protected togglePlanExpanded(planId: number): void {
    this.collapsedPlanIds.update((collapsed) => {
      const next = new Set(collapsed);
      if (next.has(planId)) {
        next.delete(planId);
      } else {
        next.add(planId);
      }
      return next;
    });
  }

  protected requestDeletePlan(plan: TradingPlan): void {
    this.planToDelete.set(plan);
    this.showDeletePlanConfirm.set(true);
  }

  protected cancelDeletePlan(): void {
    this.showDeletePlanConfirm.set(false);
    this.planToDelete.set(null);
  }

  protected confirmDeletePlan(): void {
    const plan = this.planToDelete();
    if (!plan) {
      this.cancelDeletePlan();
      return;
    }
    const id = plan.id;
    this.tradingPlanService.delete(id).subscribe({
      next: () => {
        this.plans.update((list) => list.filter((p) => p.id !== id));
        this.cancelDeletePlan();
      },
      error: () => this.cancelDeletePlan(),
    });
  }

  /** Saves the structured plan from the message for the conversation symbol and refreshes the plans list. */
  protected saveMessageAsPlan(
    conv: Conversation,
    msg: ConversationMessage,
  ): void {
    if (!msg?.plan) {
      this.errorMessage.set('No plan to save.');
      return;
    }
    this.errorMessage.set('');
    this.tradingPlanService
      .createFromPlan(conv.symbol, msg.plan, msg.patternScreenshot)
      .subscribe({
        next: () => {
          this.loadPlans(conv.symbol);
        },
        error: (err) => {
          this.errorMessage.set(
            err?.error?.message ?? err?.message ?? 'Failed to save plan.',
          );
        },
      });
  }

  /** Saves the structured pattern from the message for the conversation symbol and refreshes the patterns list. */
  protected saveMessageAsPattern(
    conv: Conversation,
    msg: ConversationMessage,
  ): void {
    if (!msg?.pattern) {
      this.errorMessage.set('No pattern to save.');
      return;
    }
    this.errorMessage.set('');
    this.recognizedPatternService
      .createFromPattern(conv.symbol, msg.pattern, msg.patternScreenshot)
      .subscribe({
        next: () => {
          this.loadPatterns(conv.symbol);
        },
        error: (err) => {
          this.errorMessage.set(
            err?.error?.message ?? err?.message ?? 'Failed to save pattern.',
          );
        },
      });
  }

  protected loadPatterns(symbol: string): void {
    this.patternsLoading.set(true);
    this.recognizedPatternService.list(symbol).subscribe({
      next: (res) => {
        this.recognizedPatterns.set(res.recognized_patterns);
        this.collapsedPatternIds.update((collapsed) => {
          const validIds = new Set(
            res.recognized_patterns.map((pattern) => pattern.id),
          );
          const next = new Set<number>();
          for (const id of collapsed) {
            if (validIds.has(id)) {
              next.add(id);
            }
          }
          return next;
        });
        this.patternsLoading.set(false);
      },
      error: () => {
        this.patternsLoading.set(false);
        this.errorMessage.set('Could not load saved recognized patterns.');
      },
    });
  }

  protected togglePatternsSection(): void {
    this.patternsSectionExpanded.update((expanded) => !expanded);
  }

  protected togglePatternExpanded(patternId: number): void {
    this.collapsedPatternIds.update((collapsed) => {
      const next = new Set(collapsed);
      if (next.has(patternId)) {
        next.delete(patternId);
      } else {
        next.add(patternId);
      }
      return next;
    });
  }

  protected requestDeletePattern(pattern: RecognizedPattern): void {
    this.patternToDelete.set(pattern);
    this.showDeletePatternConfirm.set(true);
  }

  protected cancelDeletePattern(): void {
    this.showDeletePatternConfirm.set(false);
    this.patternToDelete.set(null);
  }

  protected confirmDeletePattern(): void {
    const pattern = this.patternToDelete();
    if (!pattern) {
      this.cancelDeletePattern();
      return;
    }
    const id = pattern.id;
    this.recognizedPatternService.delete(id).subscribe({
      next: () => {
        this.recognizedPatterns.update((list) =>
          list.filter((p) => p.id !== id),
        );
        this.cancelDeletePattern();
      },
      error: () => this.cancelDeletePattern(),
    });
  }

  protected get storedScreenshotCount(): number {
    return this.storedImagesCount();
  }

  protected async onSendMessage(): Promise<void> {
    if (this.sending()) {
      this.stopStream();
      return;
    }
    if (this.sendPreparing()) {
      return;
    }
    const conv = this.selectedConversation();
    const text = this.inputText().trim();
    if (!conv || !text) {
      return;
    }

    const model = this.selectedChatModelId();
    const financeModel = this.selectedFinanceModelId();
    const visionModel = this.hasVisionModels()
      ? this.selectedVisionModelId()
      : '';

    if (!model) {
      this.errorMessage.set(
        'Wait for the model list to load, then select a model.',
      );
      return;
    }

    const sentiment = this.userSentiment();
    await this.sendOrchestrator.sendMessage({
      conversationMatchesChart: this.conversationMatchesChart(),
      conv,
      text,
      model,
      financeModel,
      visionModel,
      hasVisionModels: this.hasVisionModels(),
      provider: this.currentChatProvider(),
      financeProvider: this.currentFinanceProvider(),
      visionProvider: this.currentVisionProvider(),
      userSentiment:
        sentiment === Sentiment.Bullish || sentiment === Sentiment.Bearish
          ? sentiment
          : null,
      precomputeConfig: this.precomputeConfig(),
      chartApiInterval: this.chartInterval.apiInterval(),
      chartInterval: this.chartInterval.interval(),
      requestPlan: this.requestPlanForNextSend(),
      requestPatternReco: this.requestPatternRecoForNextSend(),
      requestRichPatternExport: this.requestRichPatternExportForNextSend(),
      requestPatternIllustration: this.requestPatternIllustrationForNextSend(),
      illustrationAvailable: this.illustrationAvailable(),
      messageAttachments: this.messageAttachments(),
      selection: this.chartSelection.selection() ?? undefined,
      humanizePhase: (phase) => this.humanizePhase(phase),
      getSelectedChatModelId: () => this.selectedChatModelId(),
      getCurrentModel: () => this.currentModel(),
      onError: (message) => this.errorMessage.set(message),
      onClearError: () => this.errorMessage.set(null),
      onSendPreparingChange: (preparing) => this.sendPreparing.set(preparing),
      onSendingChange: (sending) => {
        this.sending.set(sending);
        if (sending) {
          this.chatFollowStream = true;
        }
      },
      onPatternRecoCapturingChange: (capturing) =>
        this.patternRecoCapturing.set(capturing),
      onInputCleared: () => this.inputText.set(''),
      onDraftCleared: (symbol) => this.conversationFacade.clearDraft(symbol),
      onSendTogglesCleared: (symbol) =>
        this.conversationFacade.clearSendToggles(symbol),
      onRequestPlanConsumed: () => this.requestPlanForNextSend.set(false),
      onRequestPatternRecoConsumed: () =>
        this.requestPatternRecoForNextSend.set(false),
      onRequestRichPatternExportConsumed: () =>
        this.requestRichPatternExportForNextSend.set(false),
      onRequestPatternIllustrationConsumed: () =>
        this.requestPatternIllustrationForNextSend.set(false),
      onAttachmentsRevokedAndCleared: () => {
        for (const { url } of this.messageAttachmentUrlList) {
          URL.revokeObjectURL(url);
        }
        this.messageAttachmentUrlList = [];
        this.messageAttachmentUrls.set([]);
        this.messageAttachments.set([]);
      },
      onStreamingReset: () => {
        this.streamingContent.set('');
        this.streamingPhaseModel.set(null);
        this.streamingPhaseTrace.set([]);
        this.streamingPhaseFlow.set([]);
        this.streamingBlocks.set([]);
      },
      onStreamingPhaseModel: (status) => this.streamingPhaseModel.set(status),
      onStreamingPhaseTrace: (trace) => this.streamingPhaseTrace.set(trace),
      onStreamingPhaseFlow: (flow) => this.streamingPhaseFlow.set(flow),
      onStreamingBlocks: (blocks) => this.streamingBlocks.set(blocks),
      onStreamingContent: (content) => this.streamingContent.set(content),
      onMessagesUpdated: (convId, messages) =>
        this.updateConversationMessages(convId, messages),
      onMessagePersisted: (convId, message, fallbackError) =>
        this.persistAppendedMessage(convId, message, fallbackError),
      onScheduleScrollToBottom: () => this.scheduleChatScrollToBottom(true),
      onFlushPendingSymbolSync: () => this.flushPendingSymbolSync(),
    });
  }

  protected onInputEnter(event: Event): void {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.shiftKey) return;
    if (this.sendPreparing()) return;
    keyboardEvent.preventDefault();
    void this.onSendMessage();
  }

  /** Stops the current LLM stream (unsubscribes and closes WebSocket), saves partial reply, and frees CPU. */
  protected stopStream(): void {
    if (!this.sendOrchestrator.isStreaming() || !this.sending()) {
      return;
    }
    const conv = this.selectedConversation();
    this.sendOrchestrator.stopStream({
      convId: conv?.id,
      messages: conv ? [...conv.messages] : [],
      streamingContent: this.streamingContent(),
      streamingPhaseTrace: this.streamingPhaseTrace(),
      streamingPhaseFlow: this.streamingPhaseFlow(),
      getCurrentModel: () => this.currentModel(),
      getSelectedChatModelId: () => this.selectedChatModelId(),
      onSendingChange: (sending) => {
        this.sending.set(sending);
        if (sending) {
          this.chatFollowStream = true;
        }
      },
      onStreamingReset: () => {
        this.streamingContent.set('');
        this.streamingPhaseModel.set(null);
        this.streamingPhaseTrace.set([]);
        this.streamingPhaseFlow.set([]);
        this.streamingBlocks.set([]);
      },
      onStreamingPhaseModel: (status) => this.streamingPhaseModel.set(status),
      onStreamingPhaseTrace: (trace) => this.streamingPhaseTrace.set(trace),
      onStreamingPhaseFlow: (flow) => this.streamingPhaseFlow.set(flow),
      onStreamingBlocks: (blocks) => this.streamingBlocks.set(blocks),
      onStreamingContent: (content) => this.streamingContent.set(content),
      onMessagesUpdated: (convId, messages) =>
        this.updateConversationMessages(convId, messages),
      onMessagePersisted: (convId, message, fallbackError) =>
        this.persistAppendedMessage(convId, message, fallbackError),
      onScheduleScrollToBottom: () => this.scheduleChatScrollToBottom(true),
      onFlushPendingSymbolSync: () => this.flushPendingSymbolSync(),
    });
  }

  protected toggleRequestPlan(): void {
    this.requestPlanForNextSend.update((v) => !v);
    const sym = this.currentDraftSymbol;
    if (sym) {
      this.persistCurrentSendToggles(sym);
    }
  }

  protected toggleRequestPatternReco(): void {
    if (!this.patternRecoSectionAvailable()) return;
    this.requestPatternRecoForNextSend.update((v) => {
      const next = !v;
      if (!next) {
        this.requestRichPatternExportForNextSend.set(false);
        this.requestPatternIllustrationForNextSend.set(false);
      }
      return next;
    });
    const sym = this.currentDraftSymbol;
    if (sym) {
      this.persistCurrentSendToggles(sym);
    }
  }

  protected toggleRequestRichPatternExport(): void {
    if (!this.patternRecoSectionAvailable()) return;
    if (!this.requestPatternRecoForNextSend()) {
      this.requestPatternRecoForNextSend.set(true);
    }
    this.requestRichPatternExportForNextSend.update((v) => !v);
    if (this.requestRichPatternExportForNextSend()) {
      this.requestPatternIllustrationForNextSend.set(false);
    }
    const sym = this.currentDraftSymbol;
    if (sym) {
      this.persistCurrentSendToggles(sym);
    }
  }

  protected toggleRequestPatternIllustration(): void {
    if (!this.patternRecoSectionAvailable()) return;
    if (!this.illustrationAvailable()) return;
    if (!this.requestPatternRecoForNextSend()) {
      this.requestPatternRecoForNextSend.set(true);
    }
    this.requestPatternIllustrationForNextSend.update((v) => !v);
    if (this.requestPatternIllustrationForNextSend()) {
      this.requestRichPatternExportForNextSend.set(false);
    }
    const sym = this.currentDraftSymbol;
    if (sym) {
      this.persistCurrentSendToggles(sym);
    }
  }

  protected shortModelLabel(model: string): string {
    const slash = model.lastIndexOf('/');
    return slash >= 0 ? model.slice(slash + 1) : model;
  }

  protected stepProviderLabel(provider: string | undefined): string | null {
    return providerDisplayLabel(provider);
  }

  protected parseSectionTitle(
    line: string,
  ): { phase: string; model: string; provider?: string } | null {
    return parseChatMessageSectionTitle(line);
  }

  protected formatSectionBody(body: string): string {
    return trimChatMessageLeading(body);
  }

  protected getStreamingSectionBody(phase: string, model: string): string {
    const normalizedPhase = normalizeStreamBlockPhase(phase) ?? phase;
    const block = this.streamingBlocks().find(
      (b) =>
        (b.phase === phase || b.phase === normalizedPhase) && b.model === model,
    );
    return block?.content ?? '';
  }

  protected getStreamingSectionPlaceholder(
    phase: string,
    state: 'thinking' | 'answered',
  ): string | null {
    if (state === 'thinking') {
      switch (phase) {
        case 'vision':
          return 'Analyzing screenshots…';
        case 'pattern_vision':
          return 'Recognizing patterns…';
        case 'finance':
          return 'Running finance analysis…';
        case 'chat':
          return 'Synthesizing answer…';
        case 'illustration':
          return 'Generating AI chart card…';
        default:
          return null;
      }
    }
    switch (phase) {
      case 'vision':
        return 'Vision summary complete — passed to synthesis';
      case 'pattern_vision':
        return 'Pattern recognition complete';
      default:
        return null;
    }
  }

  protected isPhaseActivelyStreaming(step: {
    phase: string;
    model: string;
  }): boolean {
    if (!this.sending()) {
      return false;
    }
    const current = this.streamingPhaseModel();
    if (!current) {
      return false;
    }
    if (step.phase !== current.phase) {
      return false;
    }
    return current.phase === 'chat' || current.phase === 'chat_loading';
  }

  protected messageContentSections(
    content: string,
  ): Array<{ title: string; body: string }> | null {
    return parseChatMessageContentSections(content, (body) =>
      this.formatSectionBody(body),
    );
  }

  protected formatMessageModelLabel(msg: ConversationMessage): string {
    if (msg.llmTraceStates?.length) {
      return this.formatTraceStateLabel(msg.llmTraceStates, msg.llmModel);
    }
    if (msg.llmTrace?.length) {
      return this.formatTraceLabel(msg.llmTrace, msg.llmModel);
    }
    return msg.llmModel ?? 'Model';
  }

  protected formatTraceLabel(
    trace:
      | Array<{ phase: string; model: string; provider?: string }>
      | undefined,
    fallbackModel?: string,
  ): string {
    if (!trace || trace.length === 0) {
      return fallbackModel ?? 'Model';
    }
    return trace
      .map((t) =>
        formatPhaseModelLabel(
          t.phase,
          this.shortModelLabel(t.model),
          (phase) => this.humanizePhase(phase),
          t.provider,
        ),
      )
      .join(' → ');
  }

  protected formatCurrentStreamLabel(): string {
    const trace = this.streamingPhaseTrace();
    if (trace.length === 0) {
      const current = this.streamingPhaseModel();
      return current
        ? formatPhaseModelLabel(
            current.phase,
            this.shortModelLabel(current.model),
            (phase) => this.humanizePhase(phase),
            current.provider,
          )
        : 'Starting…';
    }
    return this.formatTraceLabel(trace);
  }

  protected formatTraceStateLabel(
    trace:
      | Array<{
          phase: string;
          model: string;
          provider?: string;
          state: 'thinking' | 'answered';
        }>
      | undefined,
    fallbackModel?: string,
  ): string {
    if (!trace || trace.length === 0) {
      return fallbackModel ?? 'Model';
    }
    return trace
      .map((t) => {
        const state = t.state === 'answered' ? 'Done' : 'Running';
        return `${formatPhaseModelLabel(
          t.phase,
          this.shortModelLabel(t.model),
          (phase) => this.humanizePhase(phase),
          t.provider,
        )} (${state})`;
      })
      .join(' → ');
  }

  protected humanizePhase(phase: string): string {
    return humanizeChatStreamPhase(phase);
  }

  protected phaseTokenLabel(step: {
    inputTokens?: number;
    usageInputTokens?: number;
  }): string | null {
    return formatPhaseTokenLabel(step);
  }

  protected sectionTokenLabel(
    msg: ConversationMessage,
    title: { phase: string; model: string; provider?: string },
  ): string | null {
    const step = msg.llmTraceStates?.find(
      (t) =>
        this.humanizePhase(t.phase) === title.phase &&
        this.shortModelLabel(t.model) === this.shortModelLabel(title.model) &&
        (title.provider == null ||
          this.stepProviderLabel(t.provider) === title.provider ||
          t.provider === title.provider),
    );
    return step ? formatPhaseTokenLabel(step) : null;
  }

  protected setUserSentiment(value: Sentiment | null): void {
    this.userSentiment.set(value);
  }

  protected async addCurrentScreenshots(): Promise<void> {
    if (this.isChatPopup()) {
      await this.screenshotCrossWindow.refreshFromMain();
    }
    const stored = this.screenshotService.getStoredImages();
    if (stored.length === 0) {
      return;
    }
    const storedLabels = new Set(stored.map((i) => i.label));
    const currentAttachments = this.messageAttachments();
    const hasStoredInMessage = currentAttachments.some((a) =>
      storedLabels.has(a.label),
    );
    if (hasStoredInMessage) {
      this.removeMessageAttachmentsByLabels(storedLabels);
      return;
    }
    const existingLabels = new Set(
      this.messageAttachments().map((a) => a.label),
    );
    const newItems = stored
      .filter((i) => !existingLabels.has(i.label))
      .map((i) => ({
        label: i.label,
        blob: i.blob,
        origin: i.origin,
        chartType: i.chartType,
        timeframe: i.timeframe,
        symbol: i.symbol,
        exchange_id: i.exchange_id,
      }));
    if (newItems.length === 0) {
      return;
    }
    for (const item of newItems) {
      this.messageAttachmentUrlList.push({
        label: item.label,
        url: URL.createObjectURL(item.blob),
      });
    }
    this.messageAttachmentUrls.set([...this.messageAttachmentUrlList]);
    this.messageAttachments.update((list) => [...list, ...newItems]);
  }

  /** Removes message attachments whose label is in the given set; revokes their object URLs. */
  private removeMessageAttachmentsByLabels(labels: Set<string>): void {
    const toRemove = [...labels];
    for (const label of toRemove) {
      const idx = this.messageAttachmentUrlList.findIndex(
        (u) => u.label === label,
      );
      if (idx >= 0) {
        URL.revokeObjectURL(this.messageAttachmentUrlList[idx].url);
        this.messageAttachmentUrlList.splice(idx, 1);
      }
    }
    this.messageAttachmentUrls.set([...this.messageAttachmentUrlList]);
    this.messageAttachments.update((list) =>
      list.filter((a) => !labels.has(a.label)),
    );
  }

  protected removeMessageAttachment(label: string): void {
    const idx = this.messageAttachmentUrlList.findIndex(
      (u) => u.label === label,
    );
    if (idx >= 0) {
      URL.revokeObjectURL(this.messageAttachmentUrlList[idx].url);
      this.messageAttachmentUrlList.splice(idx, 1);
      this.messageAttachmentUrls.set([...this.messageAttachmentUrlList]);
    }
    this.messageAttachments.update((list) =>
      list.filter((a) => a.label !== label),
    );
  }

  protected dismissError(): void {
    this.errorMessage.set(null);
  }

  protected toggleConversationsSidebar(): void {
    this.conversationsSidebarCollapsed.update((v) => !v);
  }

  protected toggleHeaderModels(): void {
    this.headerModelsExpanded.update((v) => !v);
  }

  protected async toggleScreenshotList(): Promise<void> {
    if (this.showScreenshotList()) {
      this.closeScreenshotList();
      return;
    }
    if (this.isChatPopup()) {
      await this.screenshotCrossWindow.refreshFromMain();
    }
    this.showScreenshotList.set(true);
  }

  protected removeStoredImage(label: string): void {
    this.screenshotService.removeStoredImageByLabel(label);
    this.screenshotCrossWindow.pushToPopup();
  }

  protected openScreenshotPreview(item: { url: string; label: string }): void {
    const list = this.screenshotListItems();
    this.imagePreview.open(item, list.length > 0 ? list : [item]);
  }

  protected patternScreenshotCarouselItems(
    live?: PatternScreenshotPayload | null,
    rich?: PatternScreenshotPayload | null,
    ai?: PatternScreenshotPayload | null,
  ): PatternScreenshotPayload[] {
    return this.patternScreenshotPresenter.carouselItems(live, rich, ai);
  }

  protected patternScreenshotDownloadContext(options?: {
    pattern?: PatternScreenshotDownloadContext['pattern'];
    symbol?: string;
    capturedAt?: Date | string;
    kind?: PatternScreenshotArtifactKind;
  }): PatternScreenshotDownloadContext {
    return this.patternScreenshotPresenter.downloadContext({
      ...options,
      symbol: options?.symbol ?? this.selectedConversation()?.symbol,
    });
  }

  protected patternScreenshotDownloadContextFromMessage(
    msg: ConversationMessage,
  ): PatternScreenshotDownloadContext {
    return this.patternScreenshotPresenter.downloadContextFromMessage(
      msg,
      this.selectedConversation()?.symbol,
    );
  }

  protected patternScreenshotLiveDisplaySrc(
    payload: PatternScreenshotPayload,
  ): string {
    return this.patternScreenshotPresenter.liveDisplaySrc(payload);
  }

  protected patternScreenshotRichDisplaySrc(payload: PatternScreenshotPayload) {
    return this.patternScreenshotPresenter.richDisplaySrc(payload);
  }

  protected patternScreenshotSvgAspectRatio(
    payload: PatternScreenshotPayload,
  ): string | null {
    return this.patternScreenshotPresenter.svgAspectRatio(payload);
  }

  protected openPatternScreenshotPreview(
    shot: PatternScreenshotPayload,
    carousel?: PatternScreenshotPayload[],
    downloadContext?: PatternScreenshotDownloadContext,
  ): void {
    this.patternScreenshotPresenter.openPreview(
      shot,
      carousel,
      downloadContext,
    );
  }

  protected deleteAllStoredScreenshots(event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    if (this.storedImagesCount() === 0) return;
    this.screenshotService.setStoredImages([]);
    this.screenshotCrossWindow.pushToPopup();
    this.revokeScreenshotListUrls();
    this.screenshotListItemsCache = [];
    this.screenshotListItems.set([]);
  }

  protected closeScreenshotList(event?: Event): void {
    event?.stopPropagation();
    event?.preventDefault();
    this.showScreenshotList.set(false);
  }

  protected onScreenshotListMouseDown(ev: MouseEvent): void {
    if (ev.button !== 0) return;
    const el = (ev.target as HTMLElement).closest(
      '.ai-chat-panel__screenshot-thumb-list',
    ) as HTMLUListElement | null;
    if (!el) return;
    ev.preventDefault();
    this.screenshotListDidDrag = false;
    this.screenshotListScrollEl = el;
    this.screenshotListDragStartX = ev.clientX;
    this.screenshotListDragScrollLeft = el.scrollLeft;
    this.screenshotListDragging.set(true);
  }

  @HostListener('document:mousemove', ['$event'])
  protected onScreenshotListMouseMove(ev: MouseEvent): void {
    if (!this.screenshotListDragging() || !this.screenshotListScrollEl) return;
    ev.preventDefault();
    const el = this.screenshotListScrollEl;
    const newScrollLeft =
      this.screenshotListDragScrollLeft -
      (ev.clientX - this.screenshotListDragStartX);
    if (newScrollLeft !== el.scrollLeft) this.screenshotListDidDrag = true;
    el.scrollLeft = newScrollLeft;
  }

  @HostListener('document:mouseup')
  protected onScreenshotListMouseUp(): void {
    this.screenshotListDragging.set(false);
    this.screenshotListScrollEl = null;
    setTimeout(() => (this.screenshotListDidDrag = false), 0);
  }

  protected onScreenshotThumbClick(
    ev: MouseEvent,
    item: { url: string; label: string },
  ): void {
    if (this.screenshotListDidDrag) {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    this.openScreenshotPreview(item);
  }

  protected onScreenshotThumbDeleteClick(ev: MouseEvent, label: string): void {
    if (this.screenshotListDidDrag) {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    ev.stopPropagation();
    this.removeStoredImage(label);
  }

  /** Emits screenshotCaptureClick when standalone and capture not disabled; parent opens the screenshot modal. */
  protected onScreenshotCaptureClick(): void {
    if (this.standaloneWindow() && !this.screenshotCaptureDisabled()) {
      this.screenshotCaptureClick.emit();
    }
  }

  protected openPrecomputeConfigModal(): void {
    this.precomputeConfigModal.open();
  }

  private revokeScreenshotListUrls(): void {
    for (const url of this.screenshotListObjectUrls) {
      URL.revokeObjectURL(url);
    }
    this.screenshotListObjectUrls = [];
  }

  private isChatPopup(): boolean {
    return typeof window !== 'undefined' && !!window.opener;
  }

  private panelActive(): boolean {
    return this.isOpen() || this.standaloneWindow();
  }

  private schedulePersistSelectedConversation(): void {
    if (this.conversationPersistTimer !== null) {
      clearTimeout(this.conversationPersistTimer);
    }
    this.conversationPersistTimer = setTimeout(() => {
      this.conversationPersistTimer = null;
      this.persistSelectedConversationNow();
    }, 300);
  }

  private persistSelectedConversationNow(): void {
    const conv = this.selectedConversation();
    if (!conv?.id) {
      return;
    }
    this.conversationService
      .updateMetadata(
        conv.id,
        this.currentChatProvider(),
        this.currentModel() ?? undefined,
      )
      .subscribe({
        error: (err: unknown) => {
          this.errorMessage.set(
            conversationPersistErrorMessage(
              err,
              'Conversation updated locally but failed to save to the server.',
            ),
          );
        },
      });
  }

  private updateConversationMessages(
    id: number,
    messages: ConversationMessage[],
  ): void {
    const provider = this.currentChatProvider();
    const model = this.currentModel() ?? undefined;
    const update = (c: Conversation): Conversation =>
      c.id === id ? { ...c, messages, provider, model } : c;
    this.conversations.update((list) => list.map(update));
    const sel = this.selectedConversation();
    if (sel?.id === id) {
      this.selectedConversation.set({
        ...sel,
        messages,
        provider,
        model,
      });
    }
  }

  protected onChatScroll(): void {
    this.chatFollowStream = this.isChatNearBottom();
    this.updateChatScrollState();
  }

  protected onPatternScreenshotLoaded(): void {
    this.scheduleChatScrollToBottom(true);
  }

  protected scrollChatToTop(): void {
    const el = this.chatScrollRef?.nativeElement;
    if (!el) {
      return;
    }
    el.scrollTo({ top: 0, behavior: 'smooth' });
  }

  protected scrollChatToBottomManual(): void {
    const anchor = this.chatScrollAnchorRef?.nativeElement;
    const el = this.chatScrollRef?.nativeElement;
    if (anchor) {
      anchor.scrollIntoView({ block: 'end', behavior: 'smooth' });
    } else if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }

  protected async exportConversationScreenshot(): Promise<void> {
    if (!this.chatExportEnabled()) {
      return;
    }
    const conv = this.selectedConversation();
    const messagesEl = this.chatMessagesRef?.nativeElement;
    const scrollEl = this.chatScrollRef?.nativeElement;
    if (!conv || !messagesEl || !scrollEl) {
      return;
    }
    const widthPx = Math.ceil(messagesEl.getBoundingClientRect().width);
    if (widthPx <= 0) {
      return;
    }
    this.chatExportInProgress.set(true);
    try {
      const blob = await this.chatConversationExport.captureMessages(
        messagesEl,
        widthPx,
      );
      const filename =
        this.chatConversationExport.buildConversationExportFilename(
          conv.symbol,
          conv.id,
        );
      triggerBlobDownload(blob, filename);
    } catch {
      this.errorMessage.set('Could not export conversation screenshot.');
    } finally {
      this.chatExportInProgress.set(false);
    }
  }

  private static readonly CHAT_SCROLL_EDGE_PX = 8;
  private static readonly CHAT_SCROLL_NEAR_BOTTOM_PX = 48;
  private static readonly CHAT_SCROLL_COALESCE_MS = 120;

  private isChatNearBottom(): boolean {
    const el = this.chatScrollRef?.nativeElement;
    if (!el) {
      return true;
    }
    const maxScroll = el.scrollHeight - el.clientHeight;
    if (maxScroll <= 0) {
      return true;
    }
    return (
      maxScroll - el.scrollTop <=
      AiChatPanelComponent.CHAT_SCROLL_NEAR_BOTTOM_PX
    );
  }

  private updateChatScrollState(): void {
    queueMicrotask(() => {
      requestAnimationFrame(() => {
        const el = this.chatScrollRef?.nativeElement;
        if (!el) {
          this.chatCanScrollUp.set(false);
          this.chatCanScrollDown.set(false);
          return;
        }
        const edge = AiChatPanelComponent.CHAT_SCROLL_EDGE_PX;
        const maxScroll = el.scrollHeight - el.clientHeight;
        this.chatCanScrollUp.set(el.scrollTop > edge);
        this.chatCanScrollDown.set(maxScroll - el.scrollTop > edge);
      });
    });
  }

  private scheduleChatScrollToBottom(force = false): void {
    if (!force && !this.sending() && !this.chatFollowStream) {
      return;
    }
    if (this.chatScrollCoalesceTimer !== null) {
      return;
    }
    this.chatScrollCoalesceTimer = setTimeout(() => {
      this.chatScrollCoalesceTimer = null;
      const smooth = !this.sending();
      this.flushChatScrollToBottom(smooth);
    }, AiChatPanelComponent.CHAT_SCROLL_COALESCE_MS);
  }

  private flushChatScrollToBottom(smooth = false): void {
    if (this.chatScrollRafId !== null) {
      cancelAnimationFrame(this.chatScrollRafId);
    }
    this.chatScrollRafId = requestAnimationFrame(() => {
      this.chatScrollRafId = null;
      this.scrollChatContainerToBottom(smooth);
      requestAnimationFrame(() => {
        this.updateChatScrollState();
      });
    });
  }

  private scrollChatContainerToBottom(smooth = false): void {
    const anchor = this.chatScrollAnchorRef?.nativeElement;
    const el = this.chatScrollRef?.nativeElement;
    if (!el) {
      return;
    }
    if (smooth && anchor) {
      anchor.scrollIntoView({ block: 'end', behavior: 'smooth' });
      return;
    }
    if (smooth) {
      el.scrollTo({
        top: Math.max(0, el.scrollHeight - el.clientHeight),
        behavior: 'smooth',
      });
      return;
    }
    el.scrollTop = Math.max(0, el.scrollHeight - el.clientHeight);
  }

  private ensureChatMessagesResizeObserver(): void {
    const el = this.chatMessagesRef?.nativeElement ?? null;
    if (el === this.chatMessagesObserverTarget) {
      return;
    }
    this.detachChatMessagesResizeObserver();
    this.chatMessagesObserverTarget = el;
    if (!el || typeof ResizeObserver === 'undefined') {
      return;
    }
    this.chatMessagesResizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const height = entry.contentRect.height;
        if (
          height > this.lastChatMessagesHeight &&
          (this.sending() || this.chatFollowStream)
        ) {
          this.scheduleChatScrollToBottom(true);
        }
        this.lastChatMessagesHeight = height;
      }
    });
    this.chatMessagesResizeObserver.observe(el);
    this.lastChatMessagesHeight = el.getBoundingClientRect().height;
  }

  private detachChatMessagesResizeObserver(): void {
    this.chatMessagesResizeObserver?.disconnect();
    this.chatMessagesResizeObserver = null;
    this.chatMessagesObserverTarget = null;
    this.lastChatMessagesHeight = 0;
  }

  private emitClose(): void {
    this.closed.emit();
  }
}
