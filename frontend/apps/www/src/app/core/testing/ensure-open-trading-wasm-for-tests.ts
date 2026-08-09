// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import init from 'open-trading-wasm';

let wasmReady: Promise<void> | null = null;

/** Initializes open-trading-wasm once for Vitest (Node Buffer module path). */
export function ensureOpenTradingWasmForTests(): Promise<void> {
  if (!wasmReady) {
    wasmReady = (async () => {
      const require = createRequire(import.meta.url);
      const wasmPath =
        require.resolve('open-trading-wasm/open_trading_wasm_bg.wasm');
      await init({ module_or_path: readFileSync(wasmPath) });
    })();
  }
  return wasmReady;
}
