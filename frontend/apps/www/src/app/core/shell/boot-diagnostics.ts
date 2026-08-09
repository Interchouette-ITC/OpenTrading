// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  disableOtNamespaces,
  enableOtNamespaces,
  otConsoleWrite,
} from '../logging';

interface BootDiagnosticsState {
  enabled: boolean;
  t0: number;
}

const state: BootDiagnosticsState = {
  enabled: false,
  t0: 0,
};

declare global {
  interface Window {
    __bootT0?: number;
  }
}

function resolveT0(): number {
  if (state.t0 > 0) {
    return state.t0;
  }
  if (typeof performance !== 'undefined') {
    const fromWindow =
      typeof globalThis !== 'undefined' &&
      'window' in globalThis &&
      globalThis.window.__bootT0;
    state.t0 =
      typeof fromWindow === 'number' && Number.isFinite(fromWindow)
        ? fromWindow
        : performance.now();
  }
  return state.t0;
}

/** Marks named boot steps when `environment.bootDebug` enables `ot:boot`. */
export const bootDiagnostics = {
  configure(config: { enabled: boolean }): void {
    state.enabled = config.enabled;
    if (config.enabled) {
      enableOtNamespaces('ot:boot');
    } else {
      disableOtNamespaces('ot:boot');
    }
  },

  mark(phase: string, detail?: string): void {
    if (!state.enabled) {
      return;
    }
    const elapsed = performance.now() - resolveT0();
    otConsoleWrite({
      ns: 'ot:boot',
      topic: phase,
      ms: elapsed,
      kv: detail ? { detail } : undefined,
    });
  },

  async measure<T>(phase: string, work: () => Promise<T>): Promise<T> {
    if (!state.enabled) {
      return work();
    }
    this.mark(`${phase}_start`);
    try {
      const result = await work();
      this.mark(`${phase}_done`);
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.mark(`${phase}_error`, message);
      throw err;
    }
  },
};
