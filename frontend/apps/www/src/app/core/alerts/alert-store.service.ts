// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { catchError, map, tap } from 'rxjs/operators';
import {
  ALERT_GROUP_COLOR_COUNT,
  ALERT_HISTORY_MAX,
  DEFAULT_ALERT_PREFERENCES,
} from '../constants/alert.constants';
import type {
  AlertDefinition,
  AlertFiringPayload,
  AlertFiringRecord,
  AlertGroup,
  AlertPreferences,
  AlertStoreData,
  CandleSoundAlert,
  ConditionAlert,
} from '../types/alert.types';
import { AlertApiService } from './alert-api.service';
import { findLastFiringForAlert } from './alert-firing-label.util';
import { normalizeAlertDefinition } from './alert-normalize.util';

function emptyStore(): AlertStoreData {
  return {
    version: 1,
    preferences: { ...DEFAULT_ALERT_PREFERENCES },
    groups: [],
    alerts: [],
    history: [],
  };
}

function newAlertId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID();
  }
  return `alert-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** In-memory alert store synced with the alerts API; optimistic updates roll back on failure. */
@Injectable({
  providedIn: 'root',
})
export class AlertStoreService {
  private readonly alertApi = inject(AlertApiService);

  private readonly store = signal<AlertStoreData>(emptyStore());
  private readonly loading = signal(false);
  private readonly error = signal<string | null>(null);
  private readonly initialized = signal(false);
  private bootstrapStarted = false;

  readonly isLoading = this.loading.asReadonly();
  readonly errorState = this.error.asReadonly();
  readonly isInitialized = this.initialized.asReadonly();

  readonly preferences = computed(() => this.store().preferences);
  readonly groups = computed(() => this.store().groups);
  readonly alerts = computed(() => this.store().alerts);
  readonly history = computed(() => this.store().history);

  readonly enabledAlerts = computed(() =>
    this.store().alerts.filter((a) => a.enabled),
  );

  readonly enabledCandleSoundAlerts = computed(() =>
    this.store().alerts.filter(
      (a): a is CandleSoundAlert => a.kind === 'candle_sound' && a.enabled,
    ),
  );

  readonly candleSoundAlerts = computed(() =>
    this.store().alerts.filter(
      (a): a is CandleSoundAlert => a.kind === 'candle_sound',
    ),
  );

  readonly conditionAlerts = computed(() =>
    this.store().alerts.filter(
      (a): a is ConditionAlert => a.kind === 'condition',
    ),
  );

  readonly enabledCount = computed(
    () => this.store().alerts.filter((a) => a.enabled).length,
  );

  /** Loads alert data from the API once per session (idempotent). */
  ensureInitialized(): void {
    if (this.bootstrapStarted || this.initialized()) {
      return;
    }
    this.bootstrapStarted = true;
    this.loading.set(true);
    this.error.set(null);
    this.alertApi.getStore().subscribe({
      next: (data) => {
        this.store.set({
          version: 1,
          preferences: { ...DEFAULT_ALERT_PREFERENCES, ...data.preferences },
          groups: Array.isArray(data.groups) ? data.groups : [],
          alerts: this.normalizeAlerts(
            Array.isArray(data.alerts) ? data.alerts : [],
          ),
          history: Array.isArray(data.history) ? data.history : [],
        });
        this.loading.set(false);
        this.initialized.set(true);
      },
      error: (err: unknown) => {
        this.bootstrapStarted = false;
        this.loading.set(false);
        this.error.set(
          err instanceof Error ? err.message : 'Failed to load alerts',
        );
      },
    });
  }

  /** Resets bootstrap state and reloads alert data from the API. */
  retryLoad(): void {
    this.bootstrapStarted = false;
    this.initialized.set(false);
    this.ensureInitialized();
  }

  /** Returns the alert definition with the given id, if present. */
  getById(id: string): AlertDefinition | undefined {
    return this.store().alerts.find((a) => a.id === id);
  }

  /** Merges preference fields locally and persists via the API. */
  updatePreferences(patch: Partial<AlertPreferences>): void {
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      preferences: { ...data.preferences, ...patch },
    }));
    this.alertApi.updatePreferences(patch).subscribe({
      error: () => this.rollback(previous),
    });
  }

  /** Inserts or updates an alert optimistically and emits the saved definition from the API. */
  upsert$(alert: AlertDefinition): Observable<AlertDefinition> {
    const now = new Date().toISOString();
    const previous = this.store();
    const idx = previous.alerts.findIndex((a) => a.id === alert.id);
    const nextAlert = this.normalizeDefinition({
      ...alert,
      updatedAt: now,
      createdAt: idx >= 0 ? previous.alerts[idx].createdAt : now,
    });
    this.patchStore((data) => {
      const alerts =
        idx >= 0
          ? data.alerts.map((a, i) => (i === idx ? nextAlert : a))
          : [...data.alerts, nextAlert];
      return { ...data, alerts };
    });
    return this.alertApi.upsertAlert(nextAlert).pipe(
      map((saved) => this.normalizeDefinition(saved)),
      tap((saved) => {
        this.patchStore((data) => ({
          ...data,
          alerts: data.alerts.map((a) => (a.id === saved.id ? saved : a)),
        }));
      }),
      catchError((err: unknown) => {
        this.rollback(previous);
        return throwError(() => err);
      }),
    );
  }

  /** Subscribes to {@link upsert$} without returning the observable. */
  upsert(alert: AlertDefinition): void {
    this.upsert$(alert).subscribe();
  }

  /** Creates a new alert with generated id and timestamps, persisting via the API. */
  create$(
    alert: Omit<AlertDefinition, 'id' | 'createdAt' | 'updatedAt'>,
  ): Observable<AlertDefinition> {
    const created = this.buildNewAlert(alert);
    return this.persistCreate(created);
  }

  /** Creates a new alert synchronously and subscribes to the persist observable. */
  create(
    alert: Omit<AlertDefinition, 'id' | 'createdAt' | 'updatedAt'>,
  ): AlertDefinition {
    const created = this.buildNewAlert(alert);
    this.persistCreate(created).subscribe();
    return created;
  }

  /** Removes an alert locally and deletes it via the API. */
  remove(id: string): void {
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      alerts: data.alerts.filter((a) => a.id !== id),
    }));
    this.alertApi.deleteAlert(id).subscribe({
      error: () => this.rollback(previous),
    });
  }

  /** Sets the enabled flag for one alert and patches via the API. */
  setEnabled(id: string, enabled: boolean): void {
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      alerts: data.alerts.map((a) =>
        a.id === id
          ? { ...a, enabled, updatedAt: new Date().toISOString() }
          : a,
      ),
    }));
    this.alertApi.patchAlert(id, { enabled }).subscribe({
      error: () => this.rollback(previous),
    });
  }

  /** Sets the enabled flag for all alerts in the group and syncs via the API. */
  setGroupEnabled(groupId: string, enabled: boolean): void {
    const now = new Date().toISOString();
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      alerts: data.alerts.map((a) =>
        a.groupId === groupId ? { ...a, enabled, updatedAt: now } : a,
      ),
    }));
    this.alertApi.setGroupEnabled(groupId, enabled).subscribe({
      error: () => this.rollback(previous),
    });
  }

  /** Assigns or clears group membership for one alert and patches via the API. */
  setAlertGroup(alertId: string, groupId: string | undefined): void {
    const now = new Date().toISOString();
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      alerts: data.alerts.map((a) =>
        a.id === alertId ? { ...a, groupId, updatedAt: now } : a,
      ),
    }));
    this.alertApi.patchAlert(alertId, { groupId }).subscribe({
      error: () => this.rollback(previous),
    });
  }

  /** Creates a group optimistically and emits the saved group from the API. */
  createGroup$(name: string, colorIndex = 0): Observable<AlertGroup> {
    const trimmed = name.trim();
    const group: AlertGroup = {
      id: newAlertId(),
      name: trimmed || 'Group',
      colorIndex: Math.max(
        0,
        Math.min(ALERT_GROUP_COLOR_COUNT - 1, colorIndex),
      ),
    };
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      groups: [...data.groups, group],
    }));
    return this.alertApi
      .createGroup(group.name, group.colorIndex, group.id)
      .pipe(
        tap((saved) => {
          this.patchStore((data) => ({
            ...data,
            groups: data.groups.map((g) => (g.id === group.id ? saved : g)),
          }));
        }),
        catchError((err: unknown) => {
          this.rollback(previous);
          return throwError(() => err);
        }),
      );
  }

  /** Creates a group synchronously and subscribes to the persist observable. */
  createGroup(name: string, colorIndex = 0): AlertGroup {
    const trimmed = name.trim();
    const group: AlertGroup = {
      id: newAlertId(),
      name: trimmed || 'Group',
      colorIndex: Math.max(
        0,
        Math.min(ALERT_GROUP_COLOR_COUNT - 1, colorIndex),
      ),
    };
    this.createGroup$(name, colorIndex).subscribe();
    return group;
  }

  /** Deletes a group, clears member group ids, and syncs via the API. */
  removeGroup(groupId: string): void {
    const now = new Date().toISOString();
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      groups: data.groups.filter((g) => g.id !== groupId),
      alerts: data.alerts.map((a) =>
        a.groupId === groupId
          ? { ...a, groupId: undefined, updatedAt: now }
          : a,
      ),
    }));
    this.alertApi.deleteGroup(groupId).subscribe({
      error: () => this.rollback(previous),
    });
  }

  /** Renames a group locally and persists the new name via the API. */
  renameGroup(groupId: string, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      groups: data.groups.map((g) =>
        g.id === groupId ? { ...g, name: trimmed } : g,
      ),
    }));
    this.alertApi.renameGroup(groupId, trimmed).subscribe({
      next: (saved) => {
        this.patchStore((data) => ({
          ...data,
          groups: data.groups.map((g) => (g.id === groupId ? saved : g)),
        }));
      },
      error: () => this.rollback(previous),
    });
  }

  /** Creates multiple candle-sound alerts from drafts and returns the created instances. */
  createBulk(
    drafts: Omit<AlertDefinition, 'id' | 'createdAt' | 'updatedAt'>[],
  ): CandleSoundAlert[] {
    return drafts.map((draft) => this.create(draft) as CandleSoundAlert);
  }

  /** Appends a firing record to history and updates alert lastFiredAt via the API. */
  recordFiring(
    alertId: string,
    symbol: string,
    summary: string,
    payload?: AlertFiringPayload,
  ): void {
    const record: AlertFiringRecord = {
      id: newAlertId(),
      alertId,
      firedAt: new Date().toISOString(),
      symbol,
      summary,
      payload,
    };
    const previous = this.store();
    this.patchStore((data) => {
      const alerts = data.alerts.map((a) =>
        a.id === alertId
          ? { ...a, lastFiredAt: record.firedAt, updatedAt: record.firedAt }
          : a,
      );
      const history = [record, ...data.history].slice(0, ALERT_HISTORY_MAX);
      return { ...data, alerts, history };
    });
    this.alertApi.recordFiring(alertId, symbol, summary, payload).subscribe({
      next: (saved) => {
        this.patchStore((data) => ({
          ...data,
          history: [
            saved,
            ...data.history.filter((h) => h.id !== record.id),
          ].slice(0, ALERT_HISTORY_MAX),
          alerts: data.alerts.map((a) =>
            a.id === alertId
              ? {
                  ...a,
                  lastFiredAt: saved.firedAt,
                  updatedAt: saved.firedAt,
                }
              : a,
          ),
        }));
      },
      error: () => this.rollback(previous),
    });
  }

  /** Clears firing history locally and via the API. */
  clearHistory(): void {
    const previous = this.store();
    this.patchStore((data) => ({ ...data, history: [] }));
    this.alertApi.clearHistory().subscribe({
      error: () => this.rollback(previous),
    });
  }

  /** Removes one history entry and recomputes affected alerts' lastFiredAt. */
  removeHistoryEntry(firingId: string): void {
    const previous = this.store();
    const removed = previous.history.find((entry) => entry.id === firingId);
    if (!removed) return;

    this.patchStore((data) => {
      const history = data.history.filter((entry) => entry.id !== firingId);
      const alerts = data.alerts.map((alert) => {
        if (alert.id !== removed.alertId) return alert;
        const last = findLastFiringForAlert(history, alert.id);
        return {
          ...alert,
          lastFiredAt: last?.firedAt,
        };
      });
      return { ...data, history, alerts };
    });

    this.alertApi.deleteFiring(firingId).subscribe({
      error: () => this.rollback(previous),
    });
  }

  private patchStore(mutate: (data: AlertStoreData) => AlertStoreData): void {
    this.store.set(mutate(this.store()));
  }

  private rollback(previous: AlertStoreData): void {
    this.store.set(previous);
    this.error.set('Failed to save alerts. Changes were reverted.');
  }

  private normalizeAlerts(alerts: AlertDefinition[]): AlertDefinition[] {
    return alerts
      .map((alert) => normalizeAlertDefinition(alert))
      .filter((alert): alert is AlertDefinition => alert !== null);
  }

  private normalizeDefinition(alert: AlertDefinition): AlertDefinition {
    const normalized = normalizeAlertDefinition(alert);
    if (!normalized) {
      throw new Error('Invalid alert definition');
    }
    return normalized;
  }

  private buildNewAlert(
    alert: Omit<AlertDefinition, 'id' | 'createdAt' | 'updatedAt'>,
  ): AlertDefinition {
    const now = new Date().toISOString();
    return this.normalizeDefinition({
      ...alert,
      id: newAlertId(),
      createdAt: now,
      updatedAt: now,
    } as AlertDefinition);
  }

  private persistCreate(created: AlertDefinition): Observable<AlertDefinition> {
    const previous = this.store();
    this.patchStore((data) => ({
      ...data,
      alerts: [...data.alerts, created],
    }));
    return this.alertApi.createAlert(created).pipe(
      map((saved) => this.normalizeDefinition(saved)),
      tap((saved) => {
        this.patchStore((data) => ({
          ...data,
          alerts: data.alerts.map((a) => (a.id === created.id ? saved : a)),
        }));
      }),
      catchError((err: unknown) => {
        this.rollback(previous);
        return throwError(() => err);
      }),
    );
  }
}
