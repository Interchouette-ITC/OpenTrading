// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ApplicationInitStatus,
  EnvironmentProviders,
  inject,
  InjectionToken,
  Provider,
  provideAppInitializer,
} from '@angular/core';
import init, { OpenTradingWasm } from 'open-trading-wasm';
import { bootDiagnostics } from '../shell/boot-diagnostics';

export const OPEN_TRADING_WASM_TOKEN = new InjectionToken<OpenTradingWasm>(
  'open-trading-wasm',
);
export const WASM_ASSET_PATH = new InjectionToken<string>('wasm_asset_path');

type Params = {
  wasm_asset_path: string;
};

export const fetchOpenTradingWasmFactory = async (
  params: Params,
): Promise<OpenTradingWasm> => {
  const wasm = await init({ module_or_path: params.wasm_asset_path });
  bootDiagnostics.mark('wasm_init_done');
  return wasm && new OpenTradingWasm();
};

/** Provide safe async. */
export function provideSafeAsync<T>(
  token: T | InjectionToken<T>,
  initializer: (params: Params) => Promise<T>,
): (Provider | EnvironmentProviders)[] {
  const container: { value?: T } = { value: undefined };
  return [
    provideAppInitializer(() => {
      const wasm_asset_path = inject(WASM_ASSET_PATH);
      return initializer({ wasm_asset_path }).then((value) => {
        container.value = value;
      });
    }),
    {
      provide: token,
      useFactory: () => {
        if (!inject(ApplicationInitStatus).done) {
          throw new Error(
            `Cannot inject ${token} until bootstrap is complete.`,
          );
        }
        return container.value;
      },
    },
  ];
}
