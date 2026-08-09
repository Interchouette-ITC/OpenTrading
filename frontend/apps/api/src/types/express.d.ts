// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

declare global {
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export {};
