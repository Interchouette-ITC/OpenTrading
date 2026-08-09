// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';
import { domToBlob } from 'modern-screenshot';

const MAX_CANVAS_HEIGHT_PX = 16_000;

/** Clones and rasterizes a chat messages container to a single PNG blob. */
@Injectable({
  providedIn: 'root',
})
export class ChatConversationExportService {
  /** Captures the full message list at the given layout width. */
  async captureMessages(
    messagesEl: HTMLElement,
    captureWidthPx: number,
  ): Promise<Blob> {
    if (messagesEl.childElementCount === 0) {
      throw new Error('No messages to export');
    }
    if (captureWidthPx <= 0) {
      throw new Error('Chat area has no width');
    }

    const captureHeightPx = messagesEl.scrollHeight;
    if (captureHeightPx <= 0) {
      throw new Error('No messages to export');
    }
    if (captureHeightPx > MAX_CANVAS_HEIGHT_PX) {
      throw new Error('Conversation too long to export as one image');
    }

    const chatEl = messagesEl.closest('.ai-chat-panel__chat');
    const backgroundColor = chatEl
      ? getComputedStyle(chatEl).backgroundColor
      : getComputedStyle(document.documentElement).backgroundColor;

    try {
      await document.fonts.ready;
    } catch {
      // fonts API optional
    }

    return domToBlob(messagesEl, {
      type: 'image/png',
      scale: window.devicePixelRatio || 1,
      width: captureWidthPx,
      height: captureHeightPx,
      backgroundColor,
      style: {
        overflow: 'visible',
        maxHeight: 'none',
        height: `${captureHeightPx}px`,
        width: `${captureWidthPx}px`,
      },
      filter: (node) => !this.shouldExcludeFromExport(node),
    });
  }

  /** Builds a filesystem-safe download name for a conversation export. */
  buildConversationExportFilename(
    symbol: string,
    conversationId: number,
  ): string {
    const safeSymbol = this.sanitizeFilename(symbol) || 'chat';
    const date = new Date().toISOString().slice(0, 10);
    return `chat-${safeSymbol}-${conversationId}-${date}.png`;
  }

  private shouldExcludeFromExport(node: Node): boolean {
    if (node instanceof HTMLButtonElement) {
      return true;
    }
    return (
      node instanceof Element &&
      node.classList.contains('ai-chat-panel__message-attachment-remove')
    );
  }

  private sanitizeFilename(label: string): string {
    return (
      label
        .replace(/[^\w\s-]/g, '')
        .replace(/\s+/g, '-')
        .slice(0, 80)
        .trim() || 'chat'
    );
  }
}
