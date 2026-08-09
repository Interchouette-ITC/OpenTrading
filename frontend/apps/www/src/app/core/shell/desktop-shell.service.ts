// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, NgZone, inject } from '@angular/core';
import {
  isDesktopShell,
  isElectron,
  isTauriShell,
} from '../constants/api.constants';
import type { ElectronMenuActionId } from '../types/electron-desktop.types';
import { AppMenuActionsService } from './app-menu-actions.service';
import { bootDiagnostics } from './boot-diagnostics';

const BRIDGE_BIND_MAX_ATTEMPTS = 40;
const BRIDGE_BIND_RETRY_MS = 50;
const MENU_DOM_EVENT = 'opentrading-menu';
const TAURI_MENU_EVENT = 'menu-action';

const MENU_ACTION_IDS: ReadonlySet<ElectronMenuActionId> = new Set([
  'legal',
  'feedback',
  'about',
  'supportDevelopment',
  'addSection',
  'addSymbol',
  'screenshot',
  'llmSettings',
  'precomputeConfig',
  'alertSounds',
]);

type TauriListen = (
  event: string,
  handler: (event: { payload: unknown }) => void,
) => Promise<() => void>;

function isMenuActionId(value: unknown): value is ElectronMenuActionId {
  return (
    typeof value === 'string' &&
    MENU_ACTION_IDS.has(value as ElectronMenuActionId)
  );
}

function readTauriApi(): {
  invoke?: (cmd: string) => Promise<unknown>;
  listen?: TauriListen;
} {
  const root = globalThis as {
    __TAURI__?: {
      core?: { invoke?: (cmd: string) => Promise<unknown> };
      event?: { listen?: TauriListen };
    };
  };
  return {
    invoke: root.__TAURI__?.core?.invoke,
    listen: root.__TAURI__?.event?.listen,
  };
}

/** Desktop shell bridge for Electron preload and Tauri events/commands. */
@Injectable({
  providedIn: 'root',
})
export class DesktopShellService {
  private readonly zone = inject(NgZone);
  private readonly appMenuActions = inject(AppMenuActionsService);
  private bridgeBound = false;
  private domListenerAttached = false;
  private lastMenuActionKey = '';
  private lastMenuActionAt = 0;

  /** Subscribes to native menu actions in a desktop shell. */
  initialize(): void {
    if (!isDesktopShell()) {
      return;
    }
    this.attachDomMenuListener();
    if (isElectron()) {
      this.bindElectronMenuBridge(0);
    }
    if (isTauriShell()) {
      this.bindTauriMenuBridge();
    }
  }

  /** Signals the host shell that the app shell has painted. */
  notifyAppReady(): void {
    if (isElectron()) {
      bootDiagnostics.mark('electron_app_ready');
      window.openTradingDesktop?.notifyAppReady?.();
      return;
    }
    if (isTauriShell()) {
      bootDiagnostics.mark('tauri_app_ready');
      const { invoke } = readTauriApi();
      if (typeof invoke === 'function') {
        void invoke('notify_app_ready');
      }
    }
  }

  private attachDomMenuListener(): void {
    if (this.domListenerAttached) {
      return;
    }
    window.addEventListener(MENU_DOM_EVENT, this.onDomMenuEvent);
    this.domListenerAttached = true;
  }

  private readonly onDomMenuEvent = (event: Event): void => {
    const detail = (event as CustomEvent<{ action?: ElectronMenuActionId }>)
      .detail;
    const action = detail?.action;
    if (isMenuActionId(action)) {
      this.zone.run(() => this.handleMenuAction(action));
    }
  };

  private bindElectronMenuBridge(attempt: number): void {
    if (this.bridgeBound) {
      return;
    }
    const bridge = window.openTradingDesktop;
    if (!bridge) {
      if (attempt < BRIDGE_BIND_MAX_ATTEMPTS) {
        window.setTimeout(
          () => this.bindElectronMenuBridge(attempt + 1),
          BRIDGE_BIND_RETRY_MS,
        );
      }
      return;
    }
    bridge.onMenuAction((action: ElectronMenuActionId) => {
      if (isMenuActionId(action)) {
        this.zone.run(() => this.handleMenuAction(action));
      }
    });
    this.bridgeBound = true;
  }

  private bindTauriMenuBridge(): void {
    const { listen } = readTauriApi();
    if (typeof listen !== 'function') {
      return;
    }
    void listen(TAURI_MENU_EVENT, (event) => {
      const payload = event.payload as { action?: unknown } | null;
      const action = payload?.action;
      if (isMenuActionId(action)) {
        this.zone.run(() => this.handleMenuAction(action));
      }
    });
  }

  private handleMenuAction(action: ElectronMenuActionId): void {
    const now = Date.now();
    if (
      action === this.lastMenuActionKey &&
      now - this.lastMenuActionAt < 150
    ) {
      return;
    }
    this.lastMenuActionKey = action;
    this.lastMenuActionAt = now;
    this.appMenuActions.dispatch(action);
  }
}
