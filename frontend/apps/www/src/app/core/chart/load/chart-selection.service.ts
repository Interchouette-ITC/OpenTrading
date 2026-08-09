// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { inject, Injectable, NgZone, signal, computed } from '@angular/core';
import { DETAIL_SELECTION_STORAGE_KEY } from '../../constants/storage-keys';
import type { DetailSelection } from '../../market/detail.service';
import { MarketType, normalizeMarketType } from '../../market/market-type.util';

const STORAGE_KEY = DETAIL_SELECTION_STORAGE_KEY;

function parseSelection(raw: string | null): DetailSelection | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      symbol?: string;
      exchangeId?: number;
      exchange?: string;
      marketType?: string;
    };
    if (
      typeof parsed?.symbol !== 'string' ||
      typeof parsed?.exchangeId !== 'number'
    ) {
      return null;
    }
    const marketTypeRaw = parsed.marketType?.trim();
    const marketType =
      marketTypeRaw && marketTypeRaw.length > 0
        ? normalizeMarketType(marketTypeRaw)
        : MarketType.Spot;
    return {
      symbol: parsed.symbol,
      exchangeId: parsed.exchangeId,
      exchange: parsed.exchange ?? '',
      marketType,
    };
  } catch {
    // ignore
  }
  return null;
}

function loadStoredSelection(): DetailSelection | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const selection = parseSelection(raw);
    if (selection && raw) {
      try {
        const parsed = JSON.parse(raw) as { marketType?: string };
        if (!parsed.marketType?.trim()) {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
        }
      } catch {
        // ignore upgrade write failures
      }
    }
    return selection;
  } catch {
    return null;
  }
}

/** Current symbol + exchange selection for the center chart area. */
@Injectable({
  providedIn: 'root',
})
export class ChartSelectionService {
  private readonly ngZone = inject(NgZone);
  private readonly selectionSignal = signal<DetailSelection | null>(
    loadStoredSelection(),
  );

  readonly selection = this.selectionSignal.asReadonly();

  readonly hasSelection = computed(() => this.selectionSignal() !== null);

  /** Syncs selection from cross-tab localStorage changes. */
  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (event: StorageEvent) => {
        if (event.key === STORAGE_KEY) {
          const next = parseSelection(event.newValue);
          this.ngZone.run(() => this.selectionSignal.set(next));
        }
      });
    }
  }

  /** Sets the current selection and writes it to localStorage when non-null. */
  setSelection(selection: DetailSelection | null): void {
    this.selectionSignal.set(selection);
    if (selection === null) {
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selection));
    } catch {
      // localStorage unavailable; selection kept in memory only.
    }
  }
}
