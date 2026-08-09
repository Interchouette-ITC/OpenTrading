// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  signal,
} from '@angular/core';
import { DomSanitizer, type SafeHtml } from '@angular/platform-browser';
import { HighlightWorkerService } from '../../core/workers/highlight-worker.service';
import {
  escapeHtml,
  formatProseMarkdown,
  hasFencedCodeBlocks,
  hasProseMarkdown,
  normalizeChatMessageContent,
  splitFencedCodeBlocks,
  trimChatMessageLeading,
} from '../../core/ai/chat-message-format.util';

/** ChatMessageBodyComponent — public API. */
@Component({
  selector: 'app-chat-message-body',
  standalone: true,
  templateUrl: './chat-message-body.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChatMessageBodyComponent {
  readonly content = input.required<string>();
  readonly streaming = input<boolean>(false);
  readonly cssClass = input<string>('');

  protected readonly html = signal<SafeHtml | null>(null);
  protected readonly plainText = signal<string>('');

  private readonly sanitizer = inject(DomSanitizer);
  private readonly highlightWorker = inject(HighlightWorkerService);

  private renderGeneration = 0;

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      const text = normalizeChatMessageContent(
        trimChatMessageLeading(this.content()),
      );
      const isStreaming = this.streaming();

      if (isStreaming) {
        this.html.set(null);
        this.plainText.set(text);
        return;
      }

      if (hasFencedCodeBlocks(text)) {
        void this.renderHighlighted(text);
        return;
      }

      if (hasProseMarkdown(text)) {
        this.renderProseMarkdown(text);
        return;
      }

      this.html.set(null);
      this.plainText.set(text);
    });
  }

  private async renderHighlighted(text: string): Promise<void> {
    const generation = ++this.renderGeneration;
    const segments = splitFencedCodeBlocks(text);
    const codeBlocks = segments
      .filter(
        (s): s is Extract<typeof s, { kind: 'code' }> => s.kind === 'code',
      )
      .map((s) => ({
        language: s.language,
        code: s.content,
      }));

    let highlighted: string[];
    try {
      highlighted = await this.highlightWorker.highlightBlocks(codeBlocks);
    } catch {
      if (generation !== this.renderGeneration) {
        return;
      }
      this.html.set(null);
      this.plainText.set(text);
      return;
    }

    if (generation !== this.renderGeneration) {
      return;
    }

    let codeIndex = 0;
    const parts: string[] = [];
    for (const segment of segments) {
      if (segment.kind === 'text') {
        const prose = formatProseMarkdown(segment.content);
        if (prose) {
          parts.push(`<div class="ai-chat-panel__msg-prose">${prose}</div>`);
        }
      } else {
        const lang = segment.language || 'json';
        const codeHtml = highlighted[codeIndex] ?? escapeHtml(segment.content);
        codeIndex += 1;
        parts.push(
          `<pre class="ai-chat-panel__code-block"><code class="hljs language-${escapeHtml(lang)}">${codeHtml}</code></pre>`,
        );
      }
    }

    this.plainText.set('');
    this.html.set(this.sanitizer.bypassSecurityTrustHtml(parts.join('')));
  }

  private renderProseMarkdown(text: string): void {
    this.plainText.set('');
    this.html.set(
      this.sanitizer.bypassSecurityTrustHtml(
        `<div class="ai-chat-panel__msg-prose">${formatProseMarkdown(text)}</div>`,
      ),
    );
  }
}
