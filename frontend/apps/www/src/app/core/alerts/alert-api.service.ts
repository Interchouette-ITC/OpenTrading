// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { API_PREFIX } from '../constants/api.constants';
import type {
  AlertDefinition,
  AlertFiringPayload,
  AlertFiringRecord,
  AlertGroup,
  AlertPreferences,
  AlertStoreData,
} from '../types/alert.types';

/** HTTP client for alert CRUD and evaluation endpoints. */
@Injectable({
  providedIn: 'root',
})
export class AlertApiService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = API_PREFIX;

  /** GET `/alerts` store payload. */
  getStore(): Observable<AlertStoreData> {
    return this.http.get<AlertStoreData>(`${this.apiUrl}/alerts`, {
      withCredentials: true,
    });
  }

  /** PATCH alert preferences. */
  updatePreferences(
    patch: Partial<AlertPreferences>,
  ): Observable<AlertPreferences> {
    return this.http.patch<AlertPreferences>(
      `${this.apiUrl}/alerts/preferences`,
      patch,
      { withCredentials: true },
    );
  }

  /** POST a new alert group. */
  createGroup(
    name: string,
    colorIndex: number,
    id?: string,
  ): Observable<AlertGroup> {
    return this.http.post<AlertGroup>(
      `${this.apiUrl}/alerts/groups`,
      { name, colorIndex, ...(id ? { id } : {}) },
      { withCredentials: true },
    );
  }

  /** PATCH group name. */
  renameGroup(groupId: string, name: string): Observable<AlertGroup> {
    return this.http.patch<AlertGroup>(
      `${this.apiUrl}/alerts/groups/${groupId}`,
      { name },
      { withCredentials: true },
    );
  }

  /** DELETE alert group. */
  deleteGroup(groupId: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/alerts/groups/${groupId}`,
      { withCredentials: true },
    );
  }

  /** PATCH group enabled flag. */
  setGroupEnabled(
    groupId: string,
    enabled: boolean,
  ): Observable<{ message: string }> {
    return this.http.patch<{ message: string }>(
      `${this.apiUrl}/alerts/groups/${groupId}/enabled`,
      { enabled },
      { withCredentials: true },
    );
  }

  /** POST a new alert definition. */
  createAlert(alert: AlertDefinition): Observable<AlertDefinition> {
    return this.http.post<AlertDefinition>(`${this.apiUrl}/alerts`, alert, {
      withCredentials: true,
    });
  }

  /** PUT alert definition by id. */
  upsertAlert(alert: AlertDefinition): Observable<AlertDefinition> {
    return this.http.put<AlertDefinition>(
      `${this.apiUrl}/alerts/${alert.id}`,
      alert,
      { withCredentials: true },
    );
  }

  /** PATCH alert enabled/group fields. */
  patchAlert(
    alertId: string,
    patch: Partial<Pick<AlertDefinition, 'enabled' | 'groupId'>>,
  ): Observable<AlertDefinition> {
    return this.http.patch<AlertDefinition>(
      `${this.apiUrl}/alerts/${alertId}`,
      patch,
      { withCredentials: true },
    );
  }

  /** DELETE alert definition. */
  deleteAlert(alertId: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/alerts/${alertId}`,
      { withCredentials: true },
    );
  }

  /** POST a firing record for an alert. */
  recordFiring(
    alertId: string,
    symbol: string,
    summary: string,
    payload?: AlertFiringPayload,
  ): Observable<AlertFiringRecord> {
    return this.http.post<AlertFiringRecord>(
      `${this.apiUrl}/alerts/${alertId}/firings`,
      { symbol, summary, payload },
      { withCredentials: true },
    );
  }

  /** DELETE all firing history. */
  clearHistory(): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/alerts/history`,
      { withCredentials: true },
    );
  }

  /** DELETE one firing history row. */
  deleteFiring(firingId: string): Observable<{ message: string }> {
    return this.http.delete<{ message: string }>(
      `${this.apiUrl}/alerts/history/${firingId}`,
      { withCredentials: true },
    );
  }
}
