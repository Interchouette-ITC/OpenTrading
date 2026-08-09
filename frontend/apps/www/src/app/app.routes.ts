// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Route } from '@angular/router';
import { MainLayoutComponent } from './components/main-layout/main-layout.component';

export const appRoutes: Route[] = [
  {
    path: '',
    component: MainLayoutComponent,
  },
  {
    path: 'ai-chat',
    loadComponent: () =>
      import('./components/ai-chat-window/ai-chat-window.component').then(
        (m) => m.AiChatWindowComponent,
      ),
  },
];
