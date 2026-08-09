// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { WatchlistService } from './watchlist.service';
import { HttpClient } from '@angular/common/http';
import { WatchlistStreamService } from './watchlist-stream.service';
import { PriceWorkerService } from '../workers/price-worker.service';
import { ChartSelectionService } from '../chart/load/chart-selection.service';
import { WATCHLIST_FORCE_REST_MODE } from '../config/watchlist-mode.token';

const emptyWatchlistResponse = {
  lists: [
    {
      id: 1,
      user_id: 'u',
      name: 'Default',
      color_index: 0,
      created_at: '',
      items: [],
    },
  ],
};

function configureWatchlistTestingModule(
  httpGetSpy: ReturnType<typeof vi.fn>,
): void {
  TestBed.configureTestingModule({
    providers: [
      WatchlistService,
      { provide: HttpClient, useValue: { get: httpGetSpy, post: vi.fn() } },
      {
        provide: WatchlistStreamService,
        useValue: {
          results$: of([]),
          connected: signal(false),
          connect: vi.fn(),
          sendWatchlist: vi.fn(),
        },
      },
      {
        provide: PriceWorkerService,
        useValue: { compute24hFromRaw: vi.fn(async () => []) },
      },
      {
        provide: ChartSelectionService,
        useValue: { setSelection: vi.fn() },
      },
      { provide: WATCHLIST_FORCE_REST_MODE, useValue: true },
    ],
  });
}

describe('WatchlistService', () => {
  let httpGetSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    httpGetSpy = vi.fn(() => of(emptyWatchlistResponse));
    configureWatchlistTestingModule(httpGetSpy);
  });

  it('ensureInitialized calls getWatchlist only once when invoked twice', () => {
    const service = TestBed.inject(WatchlistService);
    expect(httpGetSpy).toHaveBeenCalledTimes(1);

    service.ensureInitialized();
    expect(httpGetSpy).toHaveBeenCalledTimes(1);
  });

  it('ensureInitialized allows retry after HTTP error', () => {
    httpGetSpy.mockReset();
    httpGetSpy
      .mockReturnValueOnce(
        throwError(
          () => new HttpErrorResponse({ status: 500, statusText: 'Error' }),
        ),
      )
      .mockReturnValueOnce(of(emptyWatchlistResponse));

    TestBed.resetTestingModule();
    configureWatchlistTestingModule(httpGetSpy);

    const service = TestBed.inject(WatchlistService);
    expect(httpGetSpy).toHaveBeenCalledTimes(1);

    service.ensureInitialized();
    expect(httpGetSpy).toHaveBeenCalledTimes(2);
  });
});
