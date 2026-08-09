// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DestroyRef, inject, Injectable } from '@angular/core';
import { Subscription } from 'rxjs';
import type { LlmProviderId } from '../constants/llm-providers.constants';
import type { PrecomputeConfig } from '../types/precompute-config.types';
import { precomputeConfigForRequest } from '../types/precompute-config.types';
import type { DetailSelection } from '../market/detail.service';
import type {
  Conversation,
  ConversationMessage,
  PatternScreenshotPayload,
  TradingPlanPayload,
} from './conversation.service';
import {
  LlmChatService,
  type ChartViewport,
  type LlmChatContext,
  type LlmStreamStatus,
  type PatternIllustrationPayload,
  type PatternPayload,
} from './llm-chat.service';
import { HostedTurnSyncService } from './hosted-turn-sync.service';
import { LlmCredentialsService } from './llm-credentials.service';
import { PatternRecognitionService } from '../pattern/pattern-recognition.service';
import { PatternOverlayPaintDriver } from '../pattern/pattern-overlay-paint-driver.service';
import { PatternRecoCrossWindowService } from '../pattern/pattern-reco-cross-window.service';
import { PatternTurnCoordinatorService } from '../pattern/pattern-turn-coordinator.service';
import { PatternAnnotatedScreenshotService } from '../pattern/pattern-annotated-screenshot.service';
import { PatternRichExportService } from '../pattern/pattern-rich-export.service';
import { ScreenshotCrossWindowService } from '../shell/screenshot-cross-window.service';
import type { ScreenshotImage } from '../shell/screenshot.service';
import { buildTradingPlanScreenshotLabel } from '../pattern/pattern-screenshot-label.util';
import { logPatternRichExport } from '../pattern/pattern-rich-export-debug.util';
import { logPatternTurn } from '../pattern/pattern-turn-debug.util';
import {
  type AiChatStreamBlock,
  type AiChatStreamFlowStep,
  buildPartialStreamFailureContent,
  formatEmptyStreamMessage,
  mapStreamErrorMessage,
  markFlowStepsAnswered,
  normalizeStreamBlockPhase,
  resolveActiveFlowStep,
  resolveProviderForStreamPhase,
  serializeStreamingBlocks,
} from './ai-chat-stream.util';
import { ensureMessageScreenshotDataUrls } from '../pattern/pattern-screenshot-display.util';

export interface AiChatSendOrchestratorContext {
  readonly conversationMatchesChart: boolean;
  readonly conv: Conversation;
  readonly text: string;
  readonly model: string;
  readonly financeModel: string;
  readonly visionModel: string;
  readonly hasVisionModels: boolean;
  readonly provider: LlmProviderId;
  readonly financeProvider: LlmProviderId;
  readonly visionProvider: LlmProviderId;
  readonly userSentiment: 'bullish' | 'bearish' | null;
  readonly precomputeConfig: PrecomputeConfig;
  readonly chartApiInterval: string;
  readonly chartInterval: string;
  readonly requestPlan: boolean;
  readonly requestPatternReco: boolean;
  readonly requestRichPatternExport: boolean;
  readonly requestPatternIllustration: boolean;
  readonly illustrationAvailable: boolean;
  readonly messageAttachments: ScreenshotImage[];
  readonly selection: DetailSelection | null | undefined;
  readonly humanizePhase: (phase: string) => string;
  readonly getSelectedChatModelId: () => string;
  readonly getCurrentModel: () => string | null;

  onError(message: string): void;
  onClearError(): void;
  onSendPreparingChange(preparing: boolean): void;
  onSendingChange(sending: boolean): void;
  onPatternRecoCapturingChange(capturing: boolean): void;
  onInputCleared(): void;
  onDraftCleared(symbol: string): void;
  onSendTogglesCleared(symbol: string): void;
  onRequestPlanConsumed(): void;
  onRequestPatternRecoConsumed(): void;
  onRequestRichPatternExportConsumed(): void;
  onRequestPatternIllustrationConsumed(): void;
  onAttachmentsRevokedAndCleared(): void;
  onStreamingReset(): void;
  onStreamingPhaseModel(status: LlmStreamStatus | null): void;
  onStreamingPhaseTrace(trace: LlmStreamStatus[]): void;
  onStreamingPhaseFlow(flow: AiChatStreamFlowStep[]): void;
  onStreamingBlocks(blocks: AiChatStreamBlock[]): void;
  onStreamingContent(content: string): void;
  onMessagesUpdated(convId: number, messages: ConversationMessage[]): void;
  onMessagePersisted(
    convId: number,
    message: ConversationMessage,
    fallbackError: string,
  ): void;
  onScheduleScrollToBottom(): void;
  onFlushPendingSymbolSync(): void;
}

export interface AiChatStopStreamContext {
  readonly convId: number | undefined;
  readonly messages: ConversationMessage[];
  readonly streamingContent: string;
  readonly streamingPhaseTrace: LlmStreamStatus[];
  readonly streamingPhaseFlow: AiChatStreamFlowStep[];
  readonly getCurrentModel: () => string | null;
  readonly getSelectedChatModelId: () => string;

  onSendingChange(sending: boolean): void;
  onStreamingReset(): void;
  onStreamingPhaseModel(status: LlmStreamStatus | null): void;
  onStreamingPhaseTrace(trace: LlmStreamStatus[]): void;
  onStreamingPhaseFlow(flow: AiChatStreamFlowStep[]): void;
  onStreamingBlocks(blocks: AiChatStreamBlock[]): void;
  onStreamingContent(content: string): void;
  onMessagesUpdated(convId: number, messages: ConversationMessage[]): void;
  onMessagePersisted(
    convId: number,
    message: ConversationMessage,
    fallbackError: string,
  ): void;
  onScheduleScrollToBottom(): void;
  onFlushPendingSymbolSync(): void;
}

/** Runs chat send prep, LLM stream handling, and pattern-turn screenshot capture. */
@Injectable({
  providedIn: 'root',
})
export class AiChatSendOrchestratorService {
  private readonly llmCredentials = inject(LlmCredentialsService);
  private readonly llmChatService = inject(LlmChatService);
  private readonly hostedTurnSync = inject(HostedTurnSyncService);
  private readonly patternRecognition = inject(PatternRecognitionService);
  private readonly patternOverlayPaintDriver = inject(
    PatternOverlayPaintDriver,
  );
  private readonly patternRecoCrossWindow = inject(
    PatternRecoCrossWindowService,
  );
  private readonly patternTurnCoordinator = inject(
    PatternTurnCoordinatorService,
  );
  private readonly annotatedScreenshot = inject(
    PatternAnnotatedScreenshotService,
  );
  private readonly patternRichExport = inject(PatternRichExportService);
  private readonly screenshotCrossWindow = inject(ScreenshotCrossWindowService);
  private readonly destroyRef = inject(DestroyRef);

  private chatStreamSubscription: Subscription | null = null;
  private activePatternTurnId: number | null = null;
  private inFlightPatternScreenshot: PatternScreenshotPayload | null = null;
  private inFlightPatternScreenshotRich: PatternScreenshotPayload | null = null;
  private inFlightPatternScreenshotAi: PatternScreenshotPayload | null = null;

  /** Constructs the instance. */
  constructor() {
    this.destroyRef.onDestroy(() => {
      this.chatStreamSubscription?.unsubscribe();
      this.chatStreamSubscription = null;
    });
  }

  /** Whether is streaming. */
  isStreaming(): boolean {
    return this.chatStreamSubscription != null;
  }

  /** Sends message. */
  async sendMessage(ctx: AiChatSendOrchestratorContext): Promise<void> {
    if (ctx.conv == null || !ctx.text) {
      return;
    }

    if (!ctx.conversationMatchesChart) {
      ctx.onError('Switch to the matching chart symbol before sending.');
      return;
    }

    if (!ctx.model) {
      ctx.onError('Wait for the model list to load, then select a model.');
      return;
    }

    ctx.onSendPreparingChange(true);
    const requestPlan = ctx.requestPlan;
    const requestPatternReco = ctx.requestPatternReco;
    const requestPatternIllustration =
      requestPatternReco &&
      ctx.requestPatternIllustration &&
      ctx.illustrationAvailable;
    const requestRichPatternExport =
      requestPatternReco &&
      ctx.requestRichPatternExport &&
      !requestPatternIllustration;
    logPatternRichExport('send_flags', {
      requestPlan,
      requestPatternReco,
      requestPatternIllustration,
      requestRichPatternExport,
      richToggle: ctx.requestRichPatternExport,
      isChatPopup: this.patternRecoCrossWindow.isChatPopup(),
    });
    const planSectionInView = requestPlan
      ? await this.patternRecoCrossWindow.isPlanPatternRecoSectionInView()
      : false;
    const planChartActiveAtSend = requestPlan && planSectionInView;

    if (requestPatternReco || planChartActiveAtSend) {
      this.patternRecognition.clear();
      this.patternRichExport.clearAllVisionBases();
      this.patternRecoCrossWindow.clearVisionBasesOnMain();
      this.inFlightPatternScreenshot = null;
      this.inFlightPatternScreenshotRich = null;
      this.inFlightPatternScreenshotAi = null;
    }

    let patternTurnId: number | null = null;
    if (requestPatternReco) {
      patternTurnId = this.patternTurnCoordinator.beginTurn({
        richExport: requestRichPatternExport,
        onProgress: (progress) => {
          if (progress.patternScreenshot) {
            this.inFlightPatternScreenshot = progress.patternScreenshot;
          }
          if (progress.patternScreenshotRich) {
            this.inFlightPatternScreenshotRich = progress.patternScreenshotRich;
          }
        },
      });
      this.activePatternTurnId = patternTurnId;
    }

    const provider = ctx.provider;
    const financeProvider = ctx.financeProvider;
    const visionProvider = ctx.visionProvider;
    ctx.onClearError();

    let attachments: ScreenshotImage[];
    let sendPrepAborted = false;
    try {
      const resolved = await this.resolveAttachmentsForSend(
        ctx,
        requestPatternReco,
        ctx.messageAttachments,
      );
      if (resolved === null) {
        sendPrepAborted = true;
        return;
      }
      attachments = resolved;

      if (
        patternTurnId != null &&
        requestRichPatternExport &&
        requestPatternReco
      ) {
        const patternReco = attachments.find(
          (attachment) => attachment.chartType === 'patternReco',
        );
        if (patternReco) {
          await this.patternRecoCrossWindow.storeVisionBaseOnMain(
            patternTurnId,
            patternReco.blob,
            patternReco.chartViewport,
          );
        }
      }

      if (attachments.length > 0 && !ctx.visionModel) {
        ctx.onError(
          'Select a vision model from the loaded provider list before sending screenshots.',
        );
        sendPrepAborted = true;
        return;
      }
    } finally {
      ctx.onSendPreparingChange(false);
      if (sendPrepAborted && patternTurnId != null) {
        await this.patternTurnCoordinator.cancelTurn(patternTurnId);
        this.activePatternTurnId = null;
      }
    }

    const conv = ctx.conv;
    const text = ctx.text;
    const model = ctx.model;
    const financeModel = ctx.financeModel;
    const visionModel = ctx.visionModel;

    const lastMessage = conv.messages[conv.messages.length - 1];
    const duplicateUser =
      lastMessage?.role === 'user' && lastMessage.content.trim() === text;
    const userMessage: ConversationMessage = { role: 'user', content: text };
    const messages: ConversationMessage[] = duplicateUser
      ? [...conv.messages]
      : [...conv.messages, userMessage];

    ctx.onInputCleared();
    ctx.onDraftCleared(conv.symbol);
    ctx.onSendTogglesCleared(conv.symbol);
    ctx.onMessagesUpdated(conv.id, messages);
    if (!duplicateUser) {
      ctx.onMessagePersisted(
        conv.id,
        userMessage,
        'Message sent but failed to save. Your message is still visible.',
      );
    }
    ctx.onSendingChange(true);
    if (requestPlan) {
      ctx.onRequestPlanConsumed();
    }

    const selection = ctx.selection;
    const context: LlmChatContext = {
      symbol: selection?.symbol?.trim() || conv.symbol?.trim(),
      exchange_id: selection?.exchangeId,
      market_type: selection?.marketType,
      timeframe: ctx.chartApiInterval,
      precompute_config: precomputeConfigForRequest(
        ctx.precomputeConfig,
        ctx.chartInterval,
      ),
      ...(ctx.userSentiment === 'bullish' || ctx.userSentiment === 'bearish'
        ? { user_sentiment: ctx.userSentiment }
        : {}),
      finance_provider: financeProvider,
      finance_model: financeModel,
    };
    if (selection?.exchange?.trim()) {
      context.exchange = selection.exchange.trim();
    }
    if (attachments.length > 0) {
      context.screenshot_images = await this.blobsToBase64(
        attachments.map((a) => a.blob),
      );
      context.image_count = context.screenshot_images.length;
      context.vision_provider = visionProvider;
      context.vision_model = visionModel;
      const symbol = context.symbol;
      const exchange_id = context.exchange_id;
      const timeframe = context.timeframe;
      context.screenshot_image_entries = attachments.map((att, index) => ({
        index,
        label: att.label,
        origin: att.origin ?? 'in view',
        timeframe: timeframe ?? undefined,
        symbol: symbol ?? undefined,
        exchange_id: exchange_id ?? undefined,
        chart_type: att.chartType ?? undefined,
      }));
    }
    if (requestPlan) {
      context.request_plan = true;
    }
    if (requestPatternReco || planChartActiveAtSend) {
      const patternAttachment = attachments.find(
        (a) => a.chartType === 'patternReco',
      );
      const viewport =
        patternAttachment?.chartViewport ??
        (await this.resolveChartViewportForPatternReco());
      if (viewport) {
        context.chart_viewport = viewport;
        this.patternRecognition.setChartViewport(viewport);
      }
    }
    if (requestPatternReco) {
      context.request_pattern_reco = true;
    }
    if (requestPatternIllustration) {
      context.request_pattern_illustration = true;
    }
    ctx.onAttachmentsRevokedAndCleared();
    if (requestPatternReco) {
      ctx.onRequestPatternRecoConsumed();
    }
    if (requestRichPatternExport) {
      ctx.onRequestRichPatternExportConsumed();
    }
    if (requestPatternIllustration) {
      ctx.onRequestPatternIllustrationConsumed();
    }

    const convId = conv.id;
    ctx.onStreamingReset();
    const userContent =
      typeof userMessage.content === 'string' ? userMessage.content.trim() : '';
    if (userContent.length === 0) {
      ctx.onSendingChange(false);
      ctx.onError('No valid messages to send.');
      return;
    }
    const credentials = this.llmCredentials.getRequestCredentials();
    const isConversationMode = convId != null;
    const request = isConversationMode
      ? {
          conversation_id: convId,
          message: userContent,
          context,
          provider,
          model,
          credentials,
        }
      : {
          messages: messages.filter(
            (m) =>
              typeof m.content === 'string' &&
              (m.content as string).trim().length > 0,
          ) as { role: 'system' | 'user' | 'assistant'; content: string }[],
          context,
          provider,
          model,
          credentials,
        };
    if (!isConversationMode && (request.messages?.length ?? 0) === 0) {
      ctx.onSendingChange(false);
      ctx.onError('No valid messages to send.');
      return;
    }
    this.hostedTurnSync.syncTurn({
      message: userContent,
      conversation_id: convId ?? undefined,
      provider,
      model,
      context: {
        symbol: context.symbol,
        exchange_id: context.exchange_id,
        exchange: context.exchange,
        market_type: context.market_type,
        timeframe: context.timeframe,
        user_sentiment: context.user_sentiment,
        image_count: context.image_count,
        request_plan: context.request_plan,
        request_pattern_reco: context.request_pattern_reco,
        request_pattern_illustration: context.request_pattern_illustration,
      },
    });
    this.chatStreamSubscription?.unsubscribe();
    let streamedPlan: TradingPlanPayload | null = null;
    let streamedPattern: PatternPayload | null = null;
    const statusTrace: LlmStreamStatus[] = [];
    const statusFlow: AiChatStreamFlowStep[] = [];
    const streamBlocks: AiChatStreamBlock[] = [];
    let planChartActiveThisTurn = planChartActiveAtSend;
    let planCapturePromise: Promise<void> | null = null;
    let patternScreenshotForTurn:
      | ConversationMessage['patternScreenshot']
      | undefined;
    let patternScreenshotRichForTurn:
      | ConversationMessage['patternScreenshotRich']
      | undefined;
    let patternScreenshotAiForTurn:
      | ConversationMessage['patternScreenshotAi']
      | undefined;

    const applyTradingPlanFrameAndCapture = async (
      plan: TradingPlanPayload,
    ): Promise<void> => {
      const inView =
        await this.patternRecoCrossWindow.isPlanPatternRecoSectionInView();
      planChartActiveThisTurn = requestPlan && inView;
      const drawable =
        this.patternRecognition.countDrawableElementsForPlan(plan);
      const result = await this.annotatedScreenshot.run({
        label: buildTradingPlanScreenshotLabel(plan),
        inView: planChartActiveThisTurn,
        drawable,
        paint: () => this.paintTradingPlanOverlays(plan, drawable),
        capture: () => this.annotatedScreenshot.captureForChatWindow(),
      });
      if (result.payload) {
        patternScreenshotForTurn = result.payload;
        this.inFlightPatternScreenshot = result.payload;
      } else if (
        !result.ok &&
        result.reason &&
        result.reason !== 'not_in_view'
      ) {
        logPatternTurn(0, 'plan_capture', { reason: result.reason });
      }
    };

    const finalizePatternTurnScreenshots = async (): Promise<void> => {
      if (patternTurnId == null) {
        return;
      }
      const turnResult =
        await this.patternTurnCoordinator.finishTurn(patternTurnId);
      this.activePatternTurnId = null;
      patternTurnId = null;
      if (turnResult.patternScreenshot) {
        patternScreenshotForTurn = turnResult.patternScreenshot;
        this.inFlightPatternScreenshot = turnResult.patternScreenshot;
      }
      if (turnResult.patternScreenshotRich) {
        patternScreenshotRichForTurn = turnResult.patternScreenshotRich;
        this.inFlightPatternScreenshotRich = turnResult.patternScreenshotRich;
      }
    };

    const humanizePhase = ctx.humanizePhase;
    let currentStreamStatus: LlmStreamStatus | null = null;
    const roleProviders = {
      chat: provider,
      finance: financeProvider,
      vision: visionProvider,
    };
    const enrichStatus = (status: LlmStreamStatus): LlmStreamStatus => ({
      ...status,
      provider:
        status.provider ??
        resolveProviderForStreamPhase(status.phase, roleProviders),
    });

    this.chatStreamSubscription = this.llmChatService
      .chatStream(request)
      .subscribe({
        next: (chunkOrStatus) => {
          if (typeof chunkOrStatus === 'object' && chunkOrStatus !== null) {
            if ('phase' in chunkOrStatus && 'model' in chunkOrStatus) {
              const status = enrichStatus(chunkOrStatus as LlmStreamStatus);
              currentStreamStatus = status;
              ctx.onStreamingPhaseModel(status);
              const traceIdx = statusTrace.findIndex(
                (t) => t.phase === status.phase && t.model === status.model,
              );
              if (traceIdx >= 0) {
                statusTrace[traceIdx] = { ...statusTrace[traceIdx], ...status };
              } else {
                statusTrace.push(status);
              }
              ctx.onStreamingPhaseTrace([...statusTrace]);
              const flowIdx = statusFlow.findIndex(
                (t) => t.phase === status.phase && t.model === status.model,
              );
              if (flowIdx >= 0) {
                statusFlow[flowIdx] = {
                  ...statusFlow[flowIdx],
                  provider: status.provider ?? statusFlow[flowIdx].provider,
                  inputTokens:
                    status.inputTokens ?? statusFlow[flowIdx].inputTokens,
                  usageInputTokens:
                    status.usageInputTokens ??
                    statusFlow[flowIdx].usageInputTokens,
                };
              } else {
                statusFlow.push({
                  phase: status.phase,
                  model: status.model,
                  provider: status.provider,
                  state: 'thinking',
                  inputTokens: status.inputTokens,
                  usageInputTokens: status.usageInputTokens,
                });
              }
              ctx.onStreamingPhaseFlow([...statusFlow]);
            } else if ('plan' in chunkOrStatus) {
              const plan = (chunkOrStatus as { plan: TradingPlanPayload }).plan;
              streamedPlan = plan;
              if (patternTurnId == null) {
                planCapturePromise = applyTradingPlanFrameAndCapture(
                  plan,
                ).catch(() => undefined);
              }
            } else if ('patterns' in chunkOrStatus) {
              const patternPayload = chunkOrStatus as PatternPayload;
              streamedPattern = patternPayload;
              if (patternTurnId != null) {
                this.patternTurnCoordinator.submitPatternFrame(
                  patternTurnId,
                  patternPayload,
                );
              }
              const patternCount = patternPayload.patterns?.length ?? 0;
              const patternVisionBlock = streamBlocks.find(
                (b) => b.phase === 'pattern_vision',
              );
              const patternVisionHasContent =
                (patternVisionBlock?.content.trim().length ?? 0) > 0;
              if (patternCount > 0 || !patternVisionHasContent) {
                for (let i = statusFlow.length - 1; i >= 0; i--) {
                  if (statusFlow[i].phase === 'pattern_vision') {
                    if (statusFlow[i].state !== 'answered') {
                      statusFlow[i] = { ...statusFlow[i], state: 'answered' };
                      ctx.onStreamingPhaseFlow([...statusFlow]);
                    }
                    break;
                  }
                }
              }
            } else if (
              typeof chunkOrStatus === 'object' &&
              chunkOrStatus !== null &&
              'dataUrl' in chunkOrStatus &&
              'mimeType' in chunkOrStatus
            ) {
              const payload = chunkOrStatus as PatternIllustrationPayload;
              patternScreenshotAiForTurn = {
                label: payload.label,
                dataUrl: payload.dataUrl,
                mimeType: 'image/png',
              };
              this.inFlightPatternScreenshotAi = patternScreenshotAiForTurn;
            }
          } else if (typeof chunkOrStatus === 'string') {
            const current = currentStreamStatus;
            const activeStep = resolveActiveFlowStep(statusFlow, current);
            if (activeStep) {
              const flowIdx = statusFlow.findIndex(
                (t) =>
                  t.phase === activeStep.phase && t.model === activeStep.model,
              );
              if (flowIdx >= 0 && statusFlow[flowIdx].state !== 'answered') {
                statusFlow[flowIdx] = {
                  ...statusFlow[flowIdx],
                  state: 'answered',
                };
                ctx.onStreamingPhaseFlow([...statusFlow]);
              }
            }
            const blockPhase = normalizeStreamBlockPhase(
              current?.phase ?? activeStep?.phase,
            );
            const blockModel = current?.model ?? activeStep?.model;
            if (blockPhase && blockModel) {
              const blockProvider =
                current?.provider ??
                activeStep?.provider ??
                resolveProviderForStreamPhase(blockPhase, roleProviders);
              const lastBlock = streamBlocks[streamBlocks.length - 1];
              if (
                !lastBlock ||
                lastBlock.phase !== blockPhase ||
                lastBlock.model !== blockModel
              ) {
                streamBlocks.push({
                  phase: blockPhase,
                  model: blockModel,
                  provider: blockProvider,
                  content: chunkOrStatus,
                });
              } else {
                lastBlock.content += chunkOrStatus;
              }
            } else {
              const lastBlock = streamBlocks[streamBlocks.length - 1];
              if (!lastBlock) {
                streamBlocks.push({
                  phase: 'chat',
                  model: ctx.getSelectedChatModelId() || model,
                  provider: roleProviders.chat,
                  content: chunkOrStatus,
                });
              } else {
                lastBlock.content += chunkOrStatus;
              }
            }
            ctx.onStreamingBlocks([...streamBlocks]);
            ctx.onStreamingContent(
              serializeStreamingBlocks(streamBlocks, humanizePhase),
            );
          }
        },
        complete: () => {
          void (async () => {
            if (planCapturePromise) {
              await planCapturePromise;
            }
            await finalizePatternTurnScreenshots();
            this.chatStreamSubscription = null;
            ctx.onStreamingPhaseModel(null);
            ctx.onStreamingPhaseTrace([]);
            ctx.onStreamingPhaseFlow([]);
            ctx.onStreamingBlocks([]);
            const fullContent = serializeStreamingBlocks(
              streamBlocks,
              humanizePhase,
            );
            const hasContent =
              typeof fullContent === 'string' && fullContent.trim().length > 0;
            const emptyMsg = formatEmptyStreamMessage(statusTrace, {
              provider,
              model,
            });
            const content = hasContent ? fullContent : `Error: ${emptyMsg}`;
            if (!hasContent) {
              ctx.onError(emptyMsg);
            }
            const assistantMessage: ConversationMessage = {
              role: 'assistant',
              content,
              llmModel: model,
              ...(statusTrace.length > 0 && { llmTrace: [...statusTrace] }),
              ...(statusFlow.length > 0 && { llmTraceStates: [...statusFlow] }),
              ...(requestPlan && { hasPlan: true }),
              ...(streamedPlan && { plan: streamedPlan }),
              ...(requestPatternReco && { hasPattern: true }),
              ...(streamedPattern && { pattern: streamedPattern }),
              ...(patternScreenshotForTurn && {
                patternScreenshot: patternScreenshotForTurn,
              }),
              ...(patternScreenshotRichForTurn && {
                patternScreenshotRich: patternScreenshotRichForTurn,
              }),
              ...(patternScreenshotAiForTurn && {
                patternScreenshotAi: patternScreenshotAiForTurn,
              }),
            };
            const updatedMessages = [...messages, assistantMessage];
            ctx.onStreamingContent('');
            ctx.onSendingChange(false);
            this.inFlightPatternScreenshot = null;
            this.inFlightPatternScreenshotRich = null;
            this.inFlightPatternScreenshotAi = null;
            ctx.onMessagesUpdated(convId, updatedMessages);
            void ensureMessageScreenshotDataUrls(assistantMessage).then(
              (persistMessage) =>
                ctx.onMessagePersisted(
                  convId,
                  persistMessage,
                  'Message received but failed to save. Your reply is still visible.',
                ),
            );
            ctx.onFlushPendingSymbolSync();
            planChartActiveThisTurn = false;
            ctx.onScheduleScrollToBottom();
          })();
        },
        error: (err: unknown) => {
          void (async () => {
            if (planCapturePromise) {
              await planCapturePromise;
            }
            await finalizePatternTurnScreenshots();
            this.chatStreamSubscription = null;
            const msg = mapStreamErrorMessage(err);
            const resolvedFlow = markFlowStepsAnswered([...statusFlow]);
            const content = buildPartialStreamFailureContent(
              streamBlocks,
              statusFlow,
              msg,
              humanizePhase,
            );
            ctx.onStreamingPhaseModel(null);
            ctx.onStreamingPhaseTrace([]);
            ctx.onStreamingPhaseFlow([]);
            ctx.onStreamingBlocks([]);
            ctx.onStreamingContent('');
            ctx.onSendingChange(false);
            this.inFlightPatternScreenshot = null;
            this.inFlightPatternScreenshotRich = null;
            this.inFlightPatternScreenshotAi = null;
            ctx.onFlushPendingSymbolSync();
            planChartActiveThisTurn = false;
            ctx.onError(msg);
            const errorReply: ConversationMessage = {
              role: 'assistant',
              content,
              llmModel: model,
              ...(statusTrace.length > 0 && { llmTrace: [...statusTrace] }),
              ...(resolvedFlow.length > 0 && {
                llmTraceStates: resolvedFlow,
              }),
              ...(streamedPlan && { plan: streamedPlan }),
              ...(requestPatternReco && { hasPattern: true }),
              ...(streamedPattern && { pattern: streamedPattern }),
              ...(patternScreenshotForTurn && {
                patternScreenshot: patternScreenshotForTurn,
              }),
              ...(patternScreenshotRichForTurn && {
                patternScreenshotRich: patternScreenshotRichForTurn,
              }),
              ...(patternScreenshotAiForTurn && {
                patternScreenshotAi: patternScreenshotAiForTurn,
              }),
            };
            const updatedMessages = [...messages, errorReply];
            ctx.onMessagesUpdated(convId, updatedMessages);
            void ensureMessageScreenshotDataUrls(errorReply).then(
              (persistErrorReply) =>
                ctx.onMessagePersisted(
                  convId,
                  persistErrorReply,
                  'Message received but failed to save. Your reply is still visible.',
                ),
            );
            ctx.onScheduleScrollToBottom();
          })();
        },
      });
  }

  /** Stops stream. */
  stopStream(ctx: AiChatStopStreamContext): void {
    if (!this.chatStreamSubscription) {
      return;
    }
    const convId = ctx.convId;
    const messages = ctx.messages;
    this.chatStreamSubscription.unsubscribe();
    this.chatStreamSubscription = null;
    const partial = ctx.streamingContent.trim();
    const trace = [...ctx.streamingPhaseTrace];
    const traceStates = [...ctx.streamingPhaseFlow];
    const patternScreenshot = this.inFlightPatternScreenshot;
    const patternScreenshotRich = this.inFlightPatternScreenshotRich;
    this.inFlightPatternScreenshot = null;
    this.inFlightPatternScreenshotRich = null;
    ctx.onStreamingPhaseModel(null);
    ctx.onStreamingPhaseTrace([]);
    ctx.onStreamingPhaseFlow([]);
    ctx.onStreamingBlocks([]);
    ctx.onStreamingContent('');
    ctx.onSendingChange(false);
    ctx.onFlushPendingSymbolSync();
    void (async () => {
      if (this.activePatternTurnId != null) {
        await this.patternTurnCoordinator.cancelTurn(this.activePatternTurnId);
        this.activePatternTurnId = null;
      }
      const content =
        partial.length > 0 ? `${partial} [Stopped]` : '[Stopped by user]';
      const assistantMessage: ConversationMessage = {
        role: 'assistant',
        content,
        llmModel:
          ctx.getCurrentModel() ?? ctx.getSelectedChatModelId() ?? undefined,
        ...(trace.length > 0 && { llmTrace: trace }),
        ...(traceStates.length > 0 && { llmTraceStates: traceStates }),
        ...(patternScreenshot && { patternScreenshot }),
        ...(patternScreenshotRich && { patternScreenshotRich }),
      };
      if (convId != null) {
        ctx.onMessagesUpdated(convId, [...messages, assistantMessage]);
        void ensureMessageScreenshotDataUrls(assistantMessage).then(
          (persistMessage) =>
            ctx.onMessagePersisted(
              convId,
              persistMessage,
              'Stream stopped but failed to save. Partial reply is still visible.',
            ),
        );
      }
      ctx.onScheduleScrollToBottom();
    })();
  }

  private paintTradingPlanOverlays(
    plan: TradingPlanPayload,
    drawable: { overlays: number; trendlines: number },
  ): Promise<{ ok: boolean; reason?: string }> {
    if (this.patternRecoCrossWindow.isChatPopup()) {
      return this.patternRecoCrossWindow.applyTradingPlanOnMainAndWait(plan);
    }
    this.patternRecognition.setTradingPlan(plan);
    return this.patternOverlayPaintDriver.paintAndWaitUntilReady(drawable);
  }

  private blobsToBase64(blobs: Blob[]): Promise<string[]> {
    return Promise.all(
      blobs.map(
        (b) =>
          new Promise<string>((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => {
              const dataUrl = r.result as string;
              const base64 = dataUrl.split(',')[1];
              resolve(base64 ?? '');
            };
            r.onerror = () => reject(r.error);
            r.readAsDataURL(b);
          }),
      ),
    );
  }

  private async resolveAttachmentsForSend(
    ctx: AiChatSendOrchestratorContext,
    requestPatternReco: boolean,
    existing: ScreenshotImage[],
  ): Promise<ScreenshotImage[] | null> {
    if (!requestPatternReco) {
      return existing;
    }
    ctx.onPatternRecoCapturingChange(true);
    try {
      const captured =
        await this.screenshotCrossWindow.capturePatternRecoForSend();
      return [
        ...existing.filter((a) => a.chartType !== 'patternReco'),
        captured,
      ];
    } catch {
      ctx.onError(
        'Could not capture the Plan + Pattern reco chart. Add a Plan + Pattern reco section to the chart view and try again.',
      );
      return null;
    } finally {
      ctx.onPatternRecoCapturingChange(false);
    }
  }

  private async resolveChartViewportForPatternReco(): Promise<ChartViewport | null> {
    if (this.patternRecoCrossWindow.isChatPopup()) {
      return this.patternRecoCrossWindow.requestChartViewportFromMain();
    }
    return this.patternRecoCrossWindow.resolveChartViewportLocally();
  }
}
