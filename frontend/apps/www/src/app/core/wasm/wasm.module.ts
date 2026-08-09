// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  OPEN_TRADING_WASM_TOKEN,
  fetchOpenTradingWasmFactory,
  provideSafeAsync,
} from './wasm.factory';

const providers = provideSafeAsync(
  OPEN_TRADING_WASM_TOKEN,
  fetchOpenTradingWasmFactory,
);

/** NgModule providers for WASM factory bindings. */
@NgModule({
  imports: [CommonModule],
  providers,
})
export class WasmModule {}
