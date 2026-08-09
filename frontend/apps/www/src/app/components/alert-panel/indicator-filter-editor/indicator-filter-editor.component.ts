// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import type {
  AlertOperator,
  IndicatorFilter,
} from '../../../core/types/alert.types';
import {
  activeIndicatorCatalog,
  indicatorCatalogEntry,
  type IndicatorCatalogEntry,
} from '../../../core/constants/alert-indicator.catalog';
import {
  createDefaultIndicatorFilter,
  INDICATOR_FILTER_PRESETS,
  type IndicatorFilterPreset,
} from '../../../core/constants/alert-filter-presets';
import { ALERT_OPERATOR_LABELS } from '../../../core/alerts/alert-filter-label.util';
import type { IndicatorFilterEvaluation } from '../../../core/alerts/alert-condition.util';

/** IndicatorFilterEditorComponent — public API. */
@Component({
  selector: 'app-indicator-filter-editor',
  imports: [CommonModule],
  templateUrl: './indicator-filter-editor.component.html',
  styleUrl: './indicator-filter-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class IndicatorFilterEditorComponent {
  readonly filters = input.required<IndicatorFilter[]>();
  readonly checkResults = input<IndicatorFilterEvaluation[] | null>(null);
  readonly checkPassed = input<boolean | null>(null);
  readonly checkLoading = input(false);

  readonly filtersChange = output<IndicatorFilter[]>();
  readonly checkRequested = output<void>();

  protected readonly catalog = activeIndicatorCatalog();
  protected readonly presets = INDICATOR_FILTER_PRESETS;

  protected readonly hasFilters = computed(() => this.filters().length > 0);

  protected entryFor(id: string): IndicatorCatalogEntry | undefined {
    return indicatorCatalogEntry(id);
  }

  protected outputsFor(indicatorId: string) {
    return this.entryFor(indicatorId)?.outputs ?? [];
  }

  protected allowedOpsFor(indicatorId: string): AlertOperator[] {
    return this.entryFor(indicatorId)?.allowedOps ?? ['lt', 'gt'];
  }

  protected applyPreset(preset: IndicatorFilterPreset): void {
    this.filtersChange.emit(
      preset.filters.map((f: IndicatorFilter) => ({ ...f })),
    );
  }

  protected addFilter(): void {
    this.filtersChange.emit([
      ...this.filters(),
      createDefaultIndicatorFilter(),
    ]);
  }

  protected removeFilter(index: number): void {
    const next = this.filters().filter((_, i) => i !== index);
    this.filtersChange.emit(next);
  }

  protected clearFilters(): void {
    this.filtersChange.emit([]);
  }

  protected patchFilter(index: number, patch: Partial<IndicatorFilter>): void {
    const next = this.filters().map((row, i) =>
      i === index ? { ...row, ...patch } : row,
    );
    this.filtersChange.emit(next);
  }

  protected onIndicatorChange(index: number, event: Event): void {
    const indicatorId = (event.target as HTMLSelectElement).value;
    const entry = indicatorCatalogEntry(indicatorId);
    const output = entry?.outputs[0]?.key ?? 'value';
    this.patchFilter(index, {
      indicatorId,
      output,
      period: entry?.defaultPeriod,
    });
  }

  protected onOutputChange(index: number, event: Event): void {
    this.patchFilter(index, {
      output: (event.target as HTMLSelectElement).value,
    });
  }

  protected onOpChange(index: number, event: Event): void {
    this.patchFilter(index, {
      op: (event.target as HTMLSelectElement).value as AlertOperator,
    });
  }

  protected onValueInput(index: number, event: Event): void {
    const value = Number.parseFloat((event.target as HTMLInputElement).value);
    if (!Number.isFinite(value)) return;
    this.patchFilter(index, { value });
  }

  protected onPeriodInput(index: number, event: Event): void {
    const raw = (event.target as HTMLInputElement).value;
    if (raw.trim() === '') {
      this.patchFilter(index, { period: undefined });
      return;
    }
    const period = Number.parseInt(raw, 10);
    if (!Number.isFinite(period) || period <= 0) return;
    this.patchFilter(index, { period });
  }

  protected resultFor(index: number): IndicatorFilterEvaluation | undefined {
    return this.checkResults()?.[index];
  }

  protected requestCheck(): void {
    this.checkRequested.emit();
  }

  protected opLabel(op: AlertOperator): string {
    return ALERT_OPERATOR_LABELS[op] ?? op;
  }
}
