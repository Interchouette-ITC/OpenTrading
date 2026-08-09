// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import {
  API_PREFIX,
  MIN_SYMBOL_SEARCH_LENGTH,
} from '../constants/api.constants';
import { QuoteCurrency } from '../enums/quote-currency.enum';
import { MarketType } from './market-type.util';
import type { MarketSearchHit } from '../types/market-search.types';

export interface MarketSearchOptions {
  q: string;
  marketType: MarketType;
  exchangeId?: number | null;
  quote?: QuoteCurrency | null;
  limit?: number;
}

export interface MarketBrowseOptions {
  marketType: MarketType;
  exchangeId?: number | null;
  quote?: QuoteCurrency | null;
  q?: string | null;
  limit?: number;
}

export interface MarketPopularOptions {
  exchangeId?: number | null;
  quote?: QuoteCurrency | null;
  marketType?: MarketType | null;
  limit?: number;
}

/** Searches markets via HTTP and returns ranked hits. */
@Injectable({
  providedIn: 'root',
})
export class MarketSearchService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = API_PREFIX;

  /** Searches . */
  search(options: MarketSearchOptions): Observable<MarketSearchHit[]> {
    const q = (options.q || '').trim();
    if (q.length < MIN_SYMBOL_SEARCH_LENGTH) {
      return of([]);
    }
    let params = new HttpParams()
      .set('q', q)
      .set('market_type', options.marketType);
    if (options.exchangeId != null) {
      params = params.set('exchange_id', String(options.exchangeId));
    }
    if (options.quote) {
      params = params.set('quote', options.quote);
    }
    if (options.limit != null) {
      params = params.set('limit', String(options.limit));
    }
    return this.http
      .get<MarketSearchHit[]>(`${this.apiUrl}/markets/search`, { params })
      .pipe(catchError(() => of([])));
  }

  /** Browse. */
  browse(options: MarketBrowseOptions): Observable<MarketSearchHit[]> {
    const hasExchange = options.exchangeId != null;
    const hasQuote = Boolean(options.quote);
    if (!hasExchange && !hasQuote) {
      return of([]);
    }
    let params = new HttpParams().set('market_type', options.marketType);
    if (options.exchangeId != null) {
      params = params.set('exchange_id', String(options.exchangeId));
    }
    if (options.quote) {
      params = params.set('quote', options.quote);
    }
    const q = (options.q || '').trim();
    if (q) {
      params = params.set('q', q);
    }
    if (options.limit != null) {
      params = params.set('limit', String(options.limit));
    }
    return this.http.get<MarketSearchHit[]>(`${this.apiUrl}/markets/browse`, {
      params,
    });
  }

  /** Popular. */
  popular(options: MarketPopularOptions = {}): Observable<MarketSearchHit[]> {
    let params = new HttpParams();
    if (options.exchangeId != null) {
      params = params.set('exchange_id', String(options.exchangeId));
    }
    if (options.quote) {
      params = params.set('quote', options.quote);
    }
    if (options.marketType) {
      params = params.set('market_type', options.marketType);
    }
    if (options.limit != null) {
      params = params.set('limit', String(options.limit));
    }
    return this.http
      .get<MarketSearchHit[]>(`${this.apiUrl}/markets/popular`, { params })
      .pipe(catchError(() => of([])));
  }
}
