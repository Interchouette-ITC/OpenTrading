// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import {
  API_PREFIX,
  RUST_ORIGIN,
  TRADING_PREFIX,
} from '../constants/api.constants';
import { SessionService } from '../shell/session.service';

function isNestApiUrl(url: string): boolean {
  return url.includes('/api/') || url.startsWith(API_PREFIX);
}

function isRustTradingUrl(url: string): boolean {
  return (
    url.includes('/trading/') ||
    url.startsWith(TRADING_PREFIX) ||
    url.startsWith(RUST_ORIGIN)
  );
}

function isSessionBootstrapUrl(url: string): boolean {
  return url.includes('/session/ensure') || url.includes('/session/renew');
}

/** Attaches Bearer Authorization and withCredentials on Nest/Rust session requests. */
export const sessionInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(SessionService);
  let cloned = req;

  if (isNestApiUrl(req.url)) {
    const headers: Record<string, string> = {};
    if (session.sessionToken && !isSessionBootstrapUrl(req.url)) {
      headers['Authorization'] = `Bearer ${session.sessionToken}`;
    }
    cloned = cloned.clone({
      withCredentials: true,
      setHeaders: headers,
    });
  }

  if (isRustTradingUrl(req.url) && session.rustToken) {
    cloned = cloned.clone({
      setHeaders: {
        Authorization: `Bearer ${session.rustToken}`,
      },
    });
  }

  return next(cloned);
};
