// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Injectable, inject, signal, computed } from '@angular/core';
import { LocalStorageService } from './local-storage.service';
import {
  DEFAULT_CENTER_SECTIONS,
  DEFAULT_LAST_CHART_TYPE,
} from '../constants/first-load.defaults';
import { CENTER_SECTIONS_LAYOUT_STORAGE_KEY } from '../constants/storage-keys';
import type {
  CenterSectionLayout,
  CenterChartType,
} from '../types/center-chart.types';

const HEIGHT_RATIO_MIN = 0;
const HEIGHT_RATIO_MAX = 1;
const DEFAULT_HEIGHT_RATIO_NEW = 0.2;

interface StoredLayout {
  sections?: Array<{
    id: string;
    heightRatio?: number;
    widthRatio?: number;
    chartType: string;
  }>;
  lastChartType?: string;
  /** Chart type of the last removed section; default for next addSection(). */
  lastRemovedChartType?: string;
}

/** Owns center-section layout signal and persists it to localStorage. */
@Injectable({
  providedIn: 'root',
})
export class CenterSectionsLayoutService {
  private readonly storage = inject(LocalStorageService);

  private readonly sectionsSignal = signal<CenterSectionLayout[]>(
    this.loadSections(),
  );

  /** Chart type last set via setSectionChartType; persisted to storage. */
  private lastChartType: CenterChartType = this.loadLastChartType();

  readonly sections = this.sectionsSignal.asReadonly();

  readonly sectionCount = computed(() => this.sectionsSignal().length);

  /** Listens for cross-tab layout storage updates. */
  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('storage', (event: StorageEvent) => {
      if (event.key !== CENTER_SECTIONS_LAYOUT_STORAGE_KEY) return;
      this.sectionsSignal.set(this.loadSections());
      this.lastChartType = this.loadLastChartType();
    });
  }

  /** True when the layout includes a Pattern reco center section. */
  hasPatternRecoSection(): boolean {
    return this.sectionsSignal().some((s) => s.chartType === 'patternReco');
  }

  /** Id of the Pattern reco section, or null when absent. */
  patternRecoSectionId(): string | null {
    const section = this.sectionsSignal().find(
      (s) => s.chartType === 'patternReco',
    );
    return section?.id ?? null;
  }

  private loadLastChartType(): CenterChartType {
    const data = this.storage.get<StoredLayout>(
      CENTER_SECTIONS_LAYOUT_STORAGE_KEY,
      {},
    );
    return this.parseChartType(data?.lastChartType);
  }

  private loadSections(): CenterSectionLayout[] {
    if (typeof localStorage !== 'undefined') {
      const rawKey = localStorage.getItem(CENTER_SECTIONS_LAYOUT_STORAGE_KEY);
      if (rawKey === null) {
        const defaults = DEFAULT_CENTER_SECTIONS.map((s) => ({ ...s }));
        this.storage.set(CENTER_SECTIONS_LAYOUT_STORAGE_KEY, {
          sections: defaults.map((s) => ({
            id: s.id,
            heightRatio: s.heightRatio,
            chartType: s.chartType,
          })),
          lastChartType: DEFAULT_LAST_CHART_TYPE,
        });
        return defaults;
      }
    }
    const data = this.storage.get<StoredLayout>(
      CENTER_SECTIONS_LAYOUT_STORAGE_KEY,
      {},
    );
    const raw = data?.sections;
    if (!Array.isArray(raw) || raw.length === 0) {
      return [];
    }
    const parsed: CenterSectionLayout[] = raw
      .map((s) => {
        const rawRatio =
          typeof s?.heightRatio === 'number' && Number.isFinite(s.heightRatio)
            ? s.heightRatio
            : typeof s?.widthRatio === 'number' && Number.isFinite(s.widthRatio)
              ? s.widthRatio
              : undefined;
        const heightRatio =
          rawRatio !== undefined
            ? Math.min(HEIGHT_RATIO_MAX, Math.max(HEIGHT_RATIO_MIN, rawRatio))
            : undefined;
        const chartType = this.parseChartType(s?.chartType);
        if (heightRatio === undefined) return null;
        return { id: '', heightRatio, chartType };
      })
      .filter((s): s is CenterSectionLayout => s !== null);
    if (parsed.length === 0) return [];
    const sum = parsed.reduce((a, s) => a + s.heightRatio, 0);
    const normalized =
      sum > 0
        ? parsed.map((s) => ({
            ...s,
            heightRatio: s.heightRatio / sum,
          }))
        : parsed;
    return normalized.map((s, i) => ({ ...s, id: String(i) }));
  }

  private parseChartType(v: unknown): CenterChartType {
    if (v === 'vlau') return 'volume';
    if (
      v === 'none' ||
      v === 'price' ||
      v === 'volume' ||
      v === 'macd' ||
      v === 'rsi' ||
      v === 'mfi' ||
      v === 'stochRsi' ||
      v === 'cipherB' ||
      v === 'priceMa' ||
      v === 'bollinger' ||
      v === 'atr' ||
      v === 'adx' ||
      v === 'breakout' ||
      v === 'cmf' ||
      v === 'cumulativeVolume' ||
      v === 'vwap' ||
      v === 'eom' ||
      v === 'nviPvi' ||
      v === 'patternReco'
    ) {
      return v;
    }
    return 'none';
  }

  private save(): void {
    const list = this.sectionsSignal();
    const data = this.storage.get<StoredLayout>(
      CENTER_SECTIONS_LAYOUT_STORAGE_KEY,
      {},
    );
    this.storage.set(CENTER_SECTIONS_LAYOUT_STORAGE_KEY, {
      ...data,
      sections: list.map((s) => ({
        id: s.id,
        heightRatio: s.heightRatio,
        chartType: s.chartType,
      })),
      lastChartType: this.lastChartType,
    });
  }

  /** Current sections snapshot from the signal. */
  getSections(): CenterSectionLayout[] {
    return this.sectionsSignal();
  }

  /** Writes current sections and height ratios to storage. */
  persistLayout(): void {
    this.save();
  }

  /** Appends a section, renormalizes height ratios, and persists. */
  addSection(): void {
    const current = this.sectionsSignal();
    const data = this.storage.get<StoredLayout>(
      CENTER_SECTIONS_LAYOUT_STORAGE_KEY,
      {},
    );
    let chartType = this.parseChartType(data?.lastRemovedChartType);
    if (chartType === 'patternReco' && this.hasPatternRecoSection()) {
      chartType =
        this.lastChartType === 'patternReco' ? 'price' : this.lastChartType;
    }
    const newRatio = Math.min(
      DEFAULT_HEIGHT_RATIO_NEW,
      1 / (current.length + 1),
    );
    const total = current.reduce((a, s) => a + s.heightRatio, 0);
    const scale = total > 0 ? (1 - newRatio) / total : 1;
    const updated: CenterSectionLayout[] = [
      ...current.map((s) => ({ ...s, heightRatio: s.heightRatio * scale })),
      {
        id: String(current.length),
        heightRatio: newRatio,
        chartType,
      },
    ];
    this.sectionsSignal.set(updated);
    this.save();
  }

  /** Removes a section by id, reindexes, stores lastRemovedChartType, persists. */
  removeSection(id: string): void {
    const current = this.sectionsSignal();
    const index = current.findIndex((s) => s.id === id);
    if (index < 0) return;
    const removed = current[index];
    const rest = current.filter((s) => s.id !== id);
    const reindexed =
      rest.length === 0
        ? []
        : (() => {
            const sumRest = rest.reduce((a, s) => a + s.heightRatio, 0);
            const normalized =
              sumRest > 0
                ? rest.map((s) => ({
                    ...s,
                    heightRatio: s.heightRatio / sumRest,
                  }))
                : rest;
            return normalized.map((s, i) => ({ ...s, id: String(i) }));
          })();
    this.sectionsSignal.set(reindexed);
    const data = this.storage.get<StoredLayout>(
      CENTER_SECTIONS_LAYOUT_STORAGE_KEY,
      {},
    );
    this.storage.set(CENTER_SECTIONS_LAYOUT_STORAGE_KEY, {
      ...data,
      lastRemovedChartType: removed.chartType,
    });
    this.save();
  }

  /** Applies height ratios from the map, normalizes to sum 1, and persists. */
  setSectionHeightRatios(ratios: Map<string, number>): void {
    const current = this.sectionsSignal();
    const updated = current.map((s) => {
      const r = ratios.get(s.id);
      if (typeof r !== 'number' || !Number.isFinite(r)) return s;
      const clamped = Math.min(HEIGHT_RATIO_MAX, Math.max(HEIGHT_RATIO_MIN, r));
      return { ...s, heightRatio: clamped };
    });
    const sum = updated.reduce((a, s) => a + s.heightRatio, 0);
    const normalized =
      sum > 0
        ? updated.map((s) => ({ ...s, heightRatio: s.heightRatio / sum }))
        : updated;
    this.sectionsSignal.set(normalized);
    this.save();
  }

  /** Sets chartType for a section id (rejects a second patternReco) and persists. */
  setSectionChartType(id: string, chartType: CenterChartType): void {
    if (chartType === 'patternReco') {
      const existingId = this.patternRecoSectionId();
      if (existingId !== null && existingId !== id) {
        return;
      }
    }
    this.lastChartType = chartType;
    const current = this.sectionsSignal();
    const updated = current.map((s) => (s.id === id ? { ...s, chartType } : s));
    this.sectionsSignal.set(updated);
    this.save();
  }

  /** Swaps section with the one above; no-op if first. Section ids unchanged. */
  moveSectionUp(id: string): void {
    const current = this.sectionsSignal();
    const idx = current.findIndex((s) => s.id === id);
    if (idx <= 0) return;
    const reordered = [...current];
    [reordered[idx - 1], reordered[idx]] = [reordered[idx], reordered[idx - 1]];
    this.sectionsSignal.set(reordered);
    this.save();
  }

  /** Swaps section with the one below; no-op if last. Section ids unchanged. */
  moveSectionDown(id: string): void {
    const current = this.sectionsSignal();
    const idx = current.findIndex((s) => s.id === id);
    if (idx < 0 || idx >= current.length - 1) return;
    const reordered = [...current];
    [reordered[idx], reordered[idx + 1]] = [reordered[idx + 1], reordered[idx]];
    this.sectionsSignal.set(reordered);
    this.save();
  }

  /** Adjusts height ratios of the two sections that share the handle; keeps their sum constant and enforces a minimum height. */
  adjustRatios(
    aboveHandleSectionId: string,
    belowHandleSectionId: string,
    deltaRatio: number,
    containerHeightPx: number,
  ): void {
    const current = this.sectionsSignal();
    const idxAbove = current.findIndex((s) => s.id === aboveHandleSectionId);
    const idxBelow = current.findIndex((s) => s.id === belowHandleSectionId);
    if (idxAbove < 0 || idxBelow < 0 || idxBelow !== idxAbove + 1) {
      return;
    }
    if (containerHeightPx <= 0) return;

    const above = current[idxAbove];
    const below = current[idxBelow];
    const pairSum = above.heightRatio + below.heightRatio;

    const sectionMinRem = 2;
    const pxPerRem = 16;
    const minSectionRatio = (sectionMinRem * pxPerRem) / containerHeightPx;
    const minAbove =
      pairSum >= 2 * minSectionRatio ? minSectionRatio : HEIGHT_RATIO_MIN;
    const maxAbove =
      pairSum >= 2 * minSectionRatio ? pairSum - minSectionRatio : pairSum;

    const newAbove = Math.min(
      maxAbove,
      Math.max(minAbove, above.heightRatio + deltaRatio),
    );
    const newBelow = pairSum - newAbove;

    const updated = current.map((s, i) => {
      if (i === idxAbove) return { ...s, heightRatio: newAbove };
      if (i === idxBelow) return { ...s, heightRatio: newBelow };
      return s;
    });
    this.sectionsSignal.set(updated);
  }
}
