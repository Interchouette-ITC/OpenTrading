// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, effect, inject } from '@angular/core';
import type { OhlcCandle } from '../chart/load/chart.service';
import { AlertStoreService } from './alert-store.service';
import { AlertAudioService } from './alert-audio.service';
import { AlertOhlcFeedService } from './alert-ohlc-feed.service';
import { AlertWorkerService } from '../workers/alert-worker.service';
import { alertDiagnostics } from './alert-diagnostics';
import type { CandleSoundAlert } from '../types/alert.types';
import { alertOhlcFeedKey } from './alert-ohlc-subscription.util';
import {
  createAlertEvalRuntime,
  evaluateAlertsBatch,
  type AlertEvalFireResult,
  type AlertEvalRuntime,
} from './alert-evaluate.util';

interface FeedBucket {
  paramsKey: string;
  alerts: CandleSoundAlert[];
  unsubscribe: () => void;
}

/**
 * Coordinates OHLC feeds and alert evaluation via the dedicated alert worker.
 */
@Injectable({
  providedIn: 'root',
})
export class CandleAlertEvaluatorService {
  private readonly alertStore = inject(AlertStoreService);
  private readonly alertAudio = inject(AlertAudioService);
  private readonly ohlcFeed = inject(AlertOhlcFeedService);
  private readonly alertWorker = inject(AlertWorkerService);

  private readonly runtimeByAlertId = new Map<string, AlertEvalRuntime>();
  private readonly feedBuckets = new Map<string, FeedBucket>();
  private workerEvalFailed = false;

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      const enabled = this.alertStore.enabledCandleSoundAlerts();
      this.syncFeeds(enabled);
    });
    this.alertAudio.ensureGlobalUnlock();
  }

  private syncFeeds(alerts: CandleSoundAlert[]): void {
    const alertsByFeed = new Map<string, CandleSoundAlert[]>();
    for (const alert of alerts) {
      const key = alertOhlcFeedKey({
        symbol: alert.symbol,
        exchangeId: alert.exchangeId,
        interval: alert.interval,
        marketType: alert.marketType,
        limit: 120,
      });
      const list = alertsByFeed.get(key) ?? [];
      list.push(alert);
      alertsByFeed.set(key, list);
    }

    for (const [key, bucket] of this.feedBuckets) {
      if (!alertsByFeed.has(key)) {
        bucket.unsubscribe();
        this.feedBuckets.delete(key);
      }
    }

    for (const alert of alerts) {
      if (!this.runtimeByAlertId.has(alert.id)) {
        this.runtimeByAlertId.set(alert.id, createAlertEvalRuntime());
      }
    }

    for (const id of [...this.runtimeByAlertId.keys()]) {
      if (!alerts.some((alert) => alert.id === id)) {
        this.runtimeByAlertId.delete(id);
      }
    }

    for (const [key, feedAlerts] of alertsByFeed) {
      const sample = feedAlerts[0];
      if (!sample) continue;

      let bucket = this.feedBuckets.get(key);
      if (bucket) {
        bucket.alerts = feedAlerts;
        continue;
      }

      const unsubscribe = this.ohlcFeed.watch(
        {
          symbol: sample.symbol,
          exchangeId: sample.exchangeId,
          interval: sample.interval,
          marketType: sample.marketType,
        },
        (candles) => {
          void this.onFeedSnapshot(key, candles);
        },
      );

      bucket = { paramsKey: key, alerts: feedAlerts, unsubscribe };
      this.feedBuckets.set(key, bucket);
    }

    this.preloadAlertSounds(alerts);
  }

  private preloadAlertSounds(alerts: CandleSoundAlert[]): void {
    const soundIds = new Set<string>();
    for (const alert of alerts) {
      soundIds.add(alert.soundUpId);
      soundIds.add(alert.soundDownId);
      if (alert.playOnFlat) {
        soundIds.add(alert.soundFlatId);
      }
      if (alert.soundReversalId) {
        soundIds.add(alert.soundReversalId);
      }
    }
    this.alertAudio.preloadSoundIds([...soundIds]);
  }

  private async onFeedSnapshot(
    feedKey: string,
    candles: OhlcCandle[],
  ): Promise<void> {
    const bucket = this.feedBuckets.get(feedKey);
    if (!bucket) return;

    const activeAlerts = bucket.alerts;
    const runtimeByAlertId: Record<string, AlertEvalRuntime> = {};
    for (const alert of activeAlerts) {
      runtimeByAlertId[alert.id] =
        this.runtimeByAlertId.get(alert.id) ?? createAlertEvalRuntime();
    }

    let fires: AlertEvalFireResult[] = [];
    let nextRuntime = runtimeByAlertId;
    let traces: ReturnType<typeof evaluateAlertsBatch>['traces'] = [];

    if (!this.workerEvalFailed) {
      try {
        const workerResult = await this.alertWorker.evaluateAlerts({
          candles,
          alerts: activeAlerts,
          runtimeByAlertId,
        });
        fires = workerResult.fires;
        nextRuntime = workerResult.runtimeByAlertId;
        traces = workerResult.traces ?? [];
      } catch {
        this.workerEvalFailed = true;
      }
    }

    if (this.workerEvalFailed) {
      const fallback = evaluateAlertsBatch({
        candles,
        alerts: activeAlerts,
        runtimeByAlertId,
      });
      fires = fallback.fires;
      nextRuntime = fallback.runtimeByAlertId;
      traces = fallback.traces;
    }

    if (traces.length > 0) {
      alertDiagnostics.recordEvalTraces(
        traces.map((trace) => ({ ...trace, feedKey })),
      );
    }

    for (const [alertId, runtime] of Object.entries(nextRuntime)) {
      this.runtimeByAlertId.set(alertId, runtime);
    }

    for (const fire of fires) {
      void this.applyFire(fire);
    }
  }

  private async applyFire(fire: AlertEvalFireResult): Promise<void> {
    const alert = this.alertStore
      .enabledCandleSoundAlerts()
      .find((item) => item.id === fire.alertId);
    if (!alert) return;

    const outcome = await this.alertAudio.playForAlert(fire.soundId, {
      alertId: alert.id,
      volumeOverride: fire.volume,
    });

    const payload = {
      ...fire.payload,
      audioPlayed: outcome.played,
      ...(outcome.skipReason ? { audioSkipReason: outcome.skipReason } : {}),
    };

    alertDiagnostics.recordAudioOutcome({
      alertId: alert.id,
      symbol: alert.symbol,
      soundId: outcome.soundId,
      played: outcome.played,
      skipReason: outcome.skipReason ?? null,
    });

    this.alertStore.recordFiring(alert.id, alert.symbol, fire.summary, payload);
  }
}
