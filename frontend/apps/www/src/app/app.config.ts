// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ApplicationConfig,
  APP_INITIALIZER,
  importProvidersFrom,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';
import {
  provideHttpClient,
  withInterceptors,
  withInterceptorsFromDi,
} from '@angular/common/http';
import { appRoutes } from './app.routes';
import { AlertWorkerModule } from './core/workers/alert-worker.module';
import { PriceWorkerModule } from './core/workers/price-worker.module';
import { HighlightWorkerModule } from './core/workers/highlight-worker.module';
import { PatternCompositeWorkerModule } from './core/workers/pattern-composite-worker.module';
import { WasmModule } from './core/wasm/wasm.module';
import { WASM_ASSET_PATH } from './core/wasm/wasm.factory';
import { WATCHLIST_FORCE_REST_MODE } from './core/config/watchlist-mode.token';
import { environment } from '../environments/environment';
import { chartLoadDiagnostics } from './core/chart/load/chart-load-diagnostics';
import { alertDiagnostics } from './core/alerts/alert-diagnostics';
import { resolveChartLoadDebugEnabled } from './core/chart/load/chart-load-debug-config.util';
import { resolveAlertDebugEnabled } from './core/alerts/alert-debug-config.util';
import { bootDiagnostics } from './core/shell/boot-diagnostics';
import { SessionService } from './core/shell/session.service';
import { LlmCredentialsService } from './core/ai/llm-credentials.service';
import { DesktopShellService } from './core/shell/desktop-shell.service';
import { ThemeService } from './core/shell/theme.service';
import { sessionInterceptor } from './core/interceptors/session.interceptor';
import { isDesktopShell } from './core/constants/api.constants';

function initializeApp(
  session: SessionService,
  creds: LlmCredentialsService,
  desktopShell: DesktopShellService,
  theme: ThemeService,
): () => Promise<void> {
  return async () => {
    desktopShell.initialize();
    theme.initialize();
    await bootDiagnostics.measure('init_session', () => session.initialize());
    await bootDiagnostics.measure('init_creds', () => creds.initialize());
  };
}

const desktopShellHashRouting = isDesktopShell();

chartLoadDiagnostics.configure({
  enabled: resolveChartLoadDebugEnabled(environment.chartLoadDebug),
});
alertDiagnostics.configure({
  enabled: resolveAlertDebugEnabled(environment.alertDebug),
});
bootDiagnostics.configure({ enabled: environment.bootDebug });

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      appRoutes,
      ...(desktopShellHashRouting ? [withHashLocation()] : []),
    ),
    provideHttpClient(
      withInterceptors([sessionInterceptor]),
      withInterceptorsFromDi(),
    ),
    {
      provide: APP_INITIALIZER,
      useFactory: initializeApp,
      deps: [
        SessionService,
        LlmCredentialsService,
        DesktopShellService,
        ThemeService,
      ],
      multi: true,
    },
    {
      provide: WASM_ASSET_PATH,
      useValue: 'assets/open_trading_wasm_bg.wasm',
    },
    {
      provide: WATCHLIST_FORCE_REST_MODE,
      useValue: environment.forceRestMode,
    },
    importProvidersFrom(
      WasmModule,
      PriceWorkerModule,
      AlertWorkerModule,
      HighlightWorkerModule,
      PatternCompositeWorkerModule,
    ),
  ],
};
