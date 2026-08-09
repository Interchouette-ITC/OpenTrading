// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal } from '@angular/core';
import type { OhlcCandle } from './chart.service';
import { ChartTimeScaleSyncService } from '../sync/chart-time-scale-sync.service';
import { ChartLoadDiagnosticsService } from './chart-load-diagnostics.service';
import {
  CHART_LOAD_COALESCE_MS,
  CHART_LOAD_SETTLE_MAX_ATTEMPTS,
} from '../../constants/chart-load.constants';
import { buildSealedNativeAxisTicks } from '../sync';
import {
  clearOtCenterChartSettled,
  markOtCenterChartSettled,
} from '../probes/ot-center-chart-settled';

export type ChartLoadPhase = 'idle' | 'loading' | 'committed' | 'settled';

export interface ChartLoadSnapshotOffer {
  candles: OhlcCandle[];
  source: 'ws' | 'rest';
}

export type ChartLoadCommitHandler = (offer: ChartLoadSnapshotOffer) => void;
export type ChartLoadSettleHandler = (payload: {
  source: 'ws' | 'rest';
  candleCount: number;
}) => void;

/** Coordinates initial OHLC load: coalesce snapshots, single commit, pane barrier, one resumeSync. */
@Injectable({ providedIn: 'root' })
export class ChartLoadCoordinatorService {
  private readonly timeScaleSync = inject(ChartTimeScaleSyncService);
  private readonly loadDiagnostics = inject(ChartLoadDiagnosticsService);

  /** Registers pane snap provider used by diagnostics / `__ot.paneSnap`. */
  private readonly paneSnapWired = (() => {
    this.loadDiagnostics.setPaneSnapProvider(() =>
      this.timeScaleSync.snapshotAllPaneAlignments(),
    );
    return true;
  })();

  private phase: ChartLoadPhase = 'idle';
  /** True while load is loading/committed — drives paint cloak until settle Y. */
  private readonly loadActiveSignal = signal(false);
  readonly loadActive = this.loadActiveSignal.asReadonly();

  private loadId = '';
  private commitHandler: ChartLoadCommitHandler | null = null;
  private settleHandler: ChartLoadSettleHandler | null = null;
  private readonly policyYRefreshers = new Set<() => void>();
  private lastCommittedOffer: ChartLoadSnapshotOffer | null = null;
  private coalesceTimer: ReturnType<typeof setTimeout> | null = null;
  private settleRafId: number | null = null;
  private settleAttempt = 0;
  private bufferedOffer: ChartLoadSnapshotOffer | null = null;
  private readyPanes = new Set<string>();
  private commitCount = 0;
  private syncResumed = false;

  /** Sets the handler invoked when a coalesced snapshot is committed. */
  setCommitHandler(handler: ChartLoadCommitHandler | null): void {
    this.commitHandler = handler;
  }

  /** Sets the handler invoked after load settle completes. */
  setSettleHandler(handler: ChartLoadSettleHandler | null): void {
    this.settleHandler = handler;
  }

  /** Registers a refresher run after settle finalizes the shared X range. */
  registerPolicyYRefresh(refresher: () => void): () => void {
    this.policyYRefreshers.add(refresher);
    return () => {
      this.policyYRefreshers.delete(refresher);
    };
  }

  /** Returns the current load phase. */
  getPhase(): ChartLoadPhase {
    return this.phase;
  }

  /** Returns true when phase is `loading` or `committed`. */
  isInitialLoadActive(): boolean {
    return this.phase === 'loading' || this.phase === 'committed';
  }

  /** Starts a new load cycle with the given load id. */
  beginLoad(loadId: string): void {
    this.resetInternal(false);
    this.loadId = loadId;
    clearOtCenterChartSettled();
    this.setPhase('loading');
  }

  /** Clears load state and resumes time-scale sync. */
  reset(): void {
    this.resetInternal(true);
  }

  /** Buffers or forwards OHLC snapshots according to the current phase. */
  offerSnapshot(offer: ChartLoadSnapshotOffer): void {
    if (this.phase === 'idle') {
      this.commitHandler?.(offer);
      return;
    }

    if (this.phase === 'settled') {
      this.commitHandler?.(offer);
      return;
    }

    if (this.phase === 'committed') {
      if (this.loadDiagnostics.isEnabled()) {
        this.loadDiagnostics.log('candles_buffered_ignored', {
          loadId: this.loadId,
          phase: this.phase,
          count: offer.candles.length,
        });
      }
      return;
    }

    this.bufferedOffer = offer;
    this.scheduleCoalesceCommit();
  }

  /** Records a pane as ready for settle when phase is `committed`. */
  notifyPaneReady(paneId: string): void {
    if (this.phase !== 'committed') {
      return;
    }
    if (this.readyPanes.has(paneId)) {
      return;
    }
    this.readyPanes.add(paneId);
    if (this.loadDiagnostics.isEnabled()) {
      this.loadDiagnostics.log('pane_ready', {
        loadId: this.loadId,
        paneId,
        readyCount: this.readyPanes.size,
      });
    }
    this.scheduleSettleAttempt();
  }

  private scheduleCoalesceCommit(): void {
    if (this.coalesceTimer !== null) {
      return;
    }
    this.coalesceTimer = setTimeout(() => {
      this.coalesceTimer = null;
      this.flushCommit();
    }, CHART_LOAD_COALESCE_MS);
  }

  private flushCommit(): void {
    if (this.phase !== 'loading' || !this.bufferedOffer) {
      return;
    }
    const offer = this.bufferedOffer;
    this.bufferedOffer = null;
    this.commitCount += 1;
    this.setPhase('committed');
    this.lastCommittedOffer = offer;
    this.readyPanes.clear();
    this.settleAttempt = 0;

    if (this.loadDiagnostics.isEnabled()) {
      this.loadDiagnostics.log('load_commit', {
        loadId: this.loadId,
        commitCount: this.commitCount,
        source: offer.source,
        count: offer.candles.length,
      });
    }

    this.commitHandler?.(offer);
    this.scheduleSettleAttempt();
  }

  private scheduleSettleAttempt(): void {
    if (this.phase !== 'committed') {
      return;
    }
    if (this.settleRafId !== null) {
      cancelAnimationFrame(this.settleRafId);
    }
    this.settleRafId = requestAnimationFrame(() => {
      this.settleRafId = null;
      this.attemptSettle();
    });
  }

  private attemptSettle(): void {
    if (this.phase !== 'committed') {
      return;
    }

    const expected = this.timeScaleSync.getSettleExpectedPaneIds();
    if (expected.length === 0) {
      this.settleAttempt += 1;
      if (this.settleAttempt < CHART_LOAD_SETTLE_MAX_ATTEMPTS) {
        this.scheduleSettleAttempt();
      } else {
        this.finishSettle(expected);
      }
      return;
    }

    const allReady = expected.every((id) => this.readyPanes.has(id));
    if (!allReady) {
      this.settleAttempt += 1;
      if (this.settleAttempt < CHART_LOAD_SETTLE_MAX_ATTEMPTS) {
        this.scheduleSettleAttempt();
      } else {
        this.finishSettle(expected);
      }
      return;
    }

    if (!this.anyPaneHasLogicalRange(expected)) {
      this.settleAttempt += 1;
      if (this.settleAttempt < CHART_LOAD_SETTLE_MAX_ATTEMPTS) {
        this.scheduleSettleAttempt();
      } else {
        this.finishSettle(expected);
      }
      return;
    }

    this.finishSettle(expected);
  }

  private anyPaneHasLogicalRange(paneIds: readonly string[]): boolean {
    return paneIds.some((paneId) => {
      const range =
        this.timeScaleSync
          .getChart(paneId)
          ?.timeScale()
          ?.getVisibleLogicalRange() ?? null;
      return (
        range != null &&
        Number.isFinite(range.from) &&
        Number.isFinite(range.to)
      );
    });
  }

  private finishSettle(expectedPaneIds: string[]): void {
    if (this.phase !== 'committed') {
      return;
    }

    const candleCount = this.lastCommittedOffer?.candles.length ?? 0;
    const carryRange = this.timeScaleSync.hasPendingViewportCarry()
      ? this.timeScaleSync.applyViewportCarry(expectedPaneIds, candleCount)
      : null;
    const registryRange =
      carryRange ??
      this.timeScaleSync.publishInitialSyncFromRegistry(
        expectedPaneIds,
        candleCount,
      );
    const publishedRange = this.isInBoundsRange(registryRange)
      ? registryRange
      : null;

    if (!publishedRange) {
      this.settleAttempt += 1;
      if (this.settleAttempt < CHART_LOAD_SETTLE_MAX_ATTEMPTS) {
        this.scheduleSettleAttempt();
        return;
      }
      if (!this.syncResumed) {
        this.timeScaleSync.resumeSync();
        this.syncResumed = true;
      }
      this.runPolicyYRefreshers();
      this.setPhase('settled');
      return;
    }

    if (!this.syncResumed) {
      this.timeScaleSync.resumeSync();
      this.syncResumed = true;
    }

    // Single policy Y after final shared X — panes stay cloaked until this.
    this.runPolicyYRefreshers();

    this.setPhase('settled');

    this.timeScaleSync.finishViewportCarryLoad();

    const offer = this.lastCommittedOffer;
    const loadId = this.loadId;
    const invokeSettleHandler = (): void => {
      if (offer) {
        this.settleHandler?.({
          source: offer.source,
          candleCount: offer.candles.length,
        });
      }
    };

    // Wait two frames so LWC paints before settleHandler + center-chart flag.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (
          this.phase !== 'settled' ||
          this.loadId === '' ||
          this.loadId !== loadId
        ) {
          return;
        }
        if (this.loadDiagnostics.isEnabled()) {
          const candleCountForSnap =
            this.lastCommittedOffer?.candles.length ?? 0;
          const paneSnapshots =
            this.timeScaleSync.snapshotAllPaneAlignments(candleCountForSnap);
          const sharedPeriod = this.timeScaleSync.getLastVisibleTimeRange();
          const sealedAxisLabels = sharedPeriod
            ? buildSealedNativeAxisTicks(
                sharedPeriod.from,
                sharedPeriod.to,
                'en-US',
              ).map((tick) => tick.label)
            : [];
          const commitEvent = this.loadDiagnostics
            .dumpObject()
            .events.find((event) => event.event === 'load_commit');
          const startToCommitMs =
            typeof commitEvent?.t === 'number' ? commitEvent.t : null;
          const startToSettledMs = this.loadDiagnostics.elapsedMs();
          const commitToSettledMs =
            startToCommitMs != null
              ? Math.max(0, startToSettledMs - startToCommitMs)
              : null;
          this.loadDiagnostics.log('load_settled', {
            loadId: this.loadId,
            commitCount: this.commitCount,
            syncResumeCount: this.syncResumed ? 1 : 0,
            settleAttemptCount: this.settleAttempt,
            expectedPaneIds,
            readyPaneIds: [...this.readyPanes],
            paneSnapshots,
            publishedRange,
            sharedPeriod,
            sealedAxisLabels,
            timingMs: {
              startToCommit: startToCommitMs,
              commitToSettled: commitToSettledMs,
              startToSettled: startToSettledMs,
            },
          });
          this.loadDiagnostics.log('load_settle_alignment', {
            loadId: this.loadId,
            candleCount: candleCountForSnap,
            publishedRange,
            panes: paneSnapshots,
          });
        }
        markOtCenterChartSettled(this.loadId);
        invokeSettleHandler();
      });
    });
  }

  private runPolicyYRefreshers(): void {
    for (const refresher of this.policyYRefreshers) {
      refresher();
    }
  }

  private resetInternal(resumeSync: boolean): void {
    if (this.coalesceTimer !== null) {
      clearTimeout(this.coalesceTimer);
      this.coalesceTimer = null;
    }
    if (this.settleRafId !== null) {
      cancelAnimationFrame(this.settleRafId);
      this.settleRafId = null;
    }
    this.bufferedOffer = null;
    this.readyPanes.clear();
    this.commitCount = 0;
    this.settleAttempt = 0;
    this.syncResumed = false;
    this.lastCommittedOffer = null;
    this.loadId = '';
    this.setPhase('idle');
    if (resumeSync) {
      this.timeScaleSync.resumeSync();
    }
  }

  private setPhase(phase: ChartLoadPhase): void {
    this.phase = phase;
    this.loadActiveSignal.set(phase === 'loading' || phase === 'committed');
  }

  private isInBoundsRange(range: { from: number; to: number } | null): boolean {
    if (!range) {
      return false;
    }
    return (
      Number.isFinite(range.from) &&
      Number.isFinite(range.to) &&
      range.to > range.from
    );
  }
}
