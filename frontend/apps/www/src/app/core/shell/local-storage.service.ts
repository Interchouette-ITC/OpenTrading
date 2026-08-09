// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable } from '@angular/core';

/** Typed get/set/remove wrapper around localStorage. */
@Injectable({
  providedIn: 'root',
})
export class LocalStorageService {
  /** Returns . */
  get<T>(key: string, defaultValue: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return defaultValue;
      const value = JSON.parse(raw) as T;
      return value ?? defaultValue;
    } catch {
      return defaultValue;
    }
  }

  /** Sets . */
  set(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore localStorage errors (e.g. private mode, quota).
    }
  }

  /** Removes . */
  remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore localStorage errors.
    }
  }
}
