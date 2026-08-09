// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { bootDiagnostics } from './app/core/shell/boot-diagnostics';
import { environment } from './environments/environment';

bootDiagnostics.configure({ enabled: environment.bootDebug });
bootDiagnostics.mark('index_html');
bootDiagnostics.mark('bootstrap_start');

bootstrapApplication(App, appConfig)
  .then(() => bootDiagnostics.mark('bootstrap_done'))
  .catch((err) => console.error(err));
