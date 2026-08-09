// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  ViewChild,
  ViewEncapsulation,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Conversation } from '../../../core/ai/conversation.service';
import type { ScreenshotImage } from '../../../core/shell/screenshot.service';
import { attachContextMenuCloseListeners } from '../../../core/shell/context-menu-close.util';
import { AssetIconComponent } from '../../asset-icon/asset-icon.component';
import { symbolToBase } from '../../../core/market/asset-name.util';

/** AiChatInputBarComponent — public API. */
@Component({
  selector: 'app-ai-chat-input-bar',
  standalone: true,
  imports: [FormsModule, AssetIconComponent],
  templateUrl: './ai-chat-input-bar.component.html',
  styleUrl: './ai-chat-input-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
})
export class AiChatInputBarComponent {
  readonly selectedConversation = input<Conversation | null>(null);
  readonly currentSymbolForHint = input.required<string>();
  readonly messageAttachments = input.required<ScreenshotImage[]>();
  readonly attachmentUrls = input.required<{ label: string; url: string }[]>();
  readonly inputText = input.required<string>();
  readonly sending = input.required<boolean>();
  readonly sendPreparing = input.required<boolean>();
  readonly patternRecoCapturing = input.required<boolean>();
  readonly storedImagesCount = input.required<number>();
  readonly hasCurrentScreenshotsInMessage = input.required<boolean>();
  readonly requestPlanForNextSend = input.required<boolean>();
  readonly requestPatternRecoForNextSend = input.required<boolean>();
  readonly requestRichPatternExportForNextSend = input.required<boolean>();
  readonly requestPatternIllustrationForNextSend = input.required<boolean>();
  readonly illustrationAvailable = input.required<boolean>();
  readonly illustrationServiceLabel = input<string | null>(null);
  readonly patternRecoSectionAvailable = input.required<boolean>();
  readonly conversationMatchesChart = input.required<boolean>();

  readonly inputTextChange = output<string>();
  readonly draftSave = output<void>();
  readonly sendMessage = output<void>();
  readonly stopStream = output<void>();
  readonly inputEnter = output<KeyboardEvent>();
  readonly removeAttachment = output<string>();
  readonly addCurrentScreenshots = output<void>();
  readonly toggleRequestPlan = output<void>();
  readonly toggleRequestPatternReco = output<void>();
  readonly toggleRequestRichPatternExport = output<void>();
  readonly toggleRequestPatternIllustration = output<void>();

  @ViewChild('attachWrap') private readonly attachWrapRef:
    | ElementRef<HTMLElement>
    | undefined;

  protected readonly showAttachMenu = signal(false);

  private readonly destroyRef = inject(DestroyRef);
  private attachMenuCloseCleanup: (() => void) | null = null;

  protected readonly hintCacheBase = computed(() =>
    symbolToBase(this.currentSymbolForHint()),
  );

  /** Constructs the instance. */
  constructor() {
    this.destroyRef.onDestroy(() => {
      this.detachAttachMenuCloseListeners();
    });
  }

  protected getAttachmentUrl(att: ScreenshotImage): string {
    const found = this.attachmentUrls().find((u) => u.label === att.label);
    return found?.url ?? '';
  }

  protected onInputTextChange(value: string): void {
    this.inputTextChange.emit(value);
    this.draftSave.emit();
  }

  protected onInputEnter(event: Event): void {
    const keyboardEvent = event as KeyboardEvent;
    if (keyboardEvent.shiftKey) return;
    if (this.sendPreparing()) return;
    this.closeAttachMenu();
    keyboardEvent.preventDefault();
    this.inputEnter.emit(keyboardEvent);
  }

  protected onSendClick(): void {
    this.closeAttachMenu();
    this.sendMessage.emit();
  }

  protected toggleAttachMenu(): void {
    if (this.showAttachMenu()) {
      this.closeAttachMenu();
      return;
    }
    this.showAttachMenu.set(true);
    queueMicrotask(() => this.attachAttachMenuCloseListeners());
  }

  protected closeAttachMenu(): void {
    this.detachAttachMenuCloseListeners();
    this.showAttachMenu.set(false);
  }

  private attachAttachMenuCloseListeners(): void {
    this.detachAttachMenuCloseListeners();
    this.attachMenuCloseCleanup = attachContextMenuCloseListeners(
      () => this.attachWrapRef?.nativeElement,
      () => this.closeAttachMenu(),
    );
  }

  private detachAttachMenuCloseListeners(): void {
    if (this.attachMenuCloseCleanup) {
      this.attachMenuCloseCleanup();
      this.attachMenuCloseCleanup = null;
    }
  }

  protected onAddCurrentScreenshots(): void {
    this.addCurrentScreenshots.emit();
    this.closeAttachMenu();
  }
}
