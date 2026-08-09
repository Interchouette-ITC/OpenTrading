// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** True when the Electron renderer loaded the standalone AI chat hash route. */
export function isAiChatElectronRoute(): boolean {
  const hash = window.location.hash.replace(/^#\/?/, '');
  return hash === 'ai-chat' || hash.startsWith('ai-chat/');
}
