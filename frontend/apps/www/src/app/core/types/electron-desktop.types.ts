// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

export type ElectronMenuActionId =
  | 'legal'
  | 'feedback'
  | 'about'
  | 'supportDevelopment'
  | 'addSection'
  | 'addSymbol'
  | 'screenshot'
  | 'llmSettings'
  | 'precomputeConfig'
  | 'alertSounds';

export interface OpenTradingDesktopBridge {
  platform: string;
  onMenuAction: (
    listener: (action: ElectronMenuActionId) => void,
  ) => () => void;
  notifyAppReady: () => void;
}

declare global {
  interface Window {
    openTradingDesktop?: OpenTradingDesktopBridge;
  }
}
