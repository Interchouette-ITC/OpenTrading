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
import {
  REVERSAL_PATTERN_CATALOG,
  reversalKindLabel,
} from '../../../core/constants/alert-reversal.constants';
import type { ReversalPatternId } from '../../../core/types/alert.types';
import type { ReversalKindCode } from '../../../core/pattern/reversal.util';
import { AlertSoundPickerComponent } from '../alert-sound-picker/alert-sound-picker.component';

/** ReversalSoundsEditorComponent — public API. */
@Component({
  selector: 'app-reversal-sounds-editor',
  imports: [CommonModule, AlertSoundPickerComponent],
  templateUrl: './reversal-sounds-editor.component.html',
  styleUrl: './reversal-sounds-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ReversalSoundsEditorComponent {
  readonly enabled = input(false);
  readonly soundReversalId = input('');
  readonly patterns = input<ReversalPatternId[]>([]);
  readonly overridesDirection = input(true);
  readonly scanResult = input<ReversalKindCode | null>(null);
  readonly scanLoading = input(false);
  readonly volume = input<number>();

  readonly volumeChange = output<number>();

  readonly enabledChange = output<boolean>();
  readonly soundReversalIdChange = output<string>();
  readonly patternsChange = output<ReversalPatternId[]>();
  readonly overridesDirectionChange = output<boolean>();
  readonly scanRequested = output<void>();

  protected readonly catalog = REVERSAL_PATTERN_CATALOG;

  protected readonly patternCount = computed(() => this.patterns().length);

  protected readonly scanLabel = computed(() => {
    const code = this.scanResult();
    if (code === null || code === 0) {
      return 'No reversal on the last closed bar.';
    }
    return `Found: ${reversalKindLabel(code)}`;
  });

  protected readonly scanFound = computed(() => {
    const code = this.scanResult();
    return code !== null && code !== 0;
  });

  protected isPatternSelected(id: ReversalPatternId): boolean {
    return this.patterns().includes(id);
  }

  protected togglePattern(id: ReversalPatternId): void {
    const current = this.patterns();
    const next = current.includes(id)
      ? current.filter((p) => p !== id)
      : [...current, id];
    this.patternsChange.emit(next);
  }

  protected selectAllPatterns(): void {
    this.patternsChange.emit(this.catalog.map((p) => p.id));
  }

  protected clearPatterns(): void {
    this.patternsChange.emit([]);
  }

  protected onEnabledChange(event: Event): void {
    const checked = (event.target as HTMLInputElement).checked;
    this.enabledChange.emit(checked);
    if (checked && this.patterns().length === 0) {
      this.selectAllPatterns();
    }
  }

  protected onOverridesChange(event: Event): void {
    this.overridesDirectionChange.emit(
      (event.target as HTMLInputElement).checked,
    );
  }

  protected requestScan(): void {
    this.scanRequested.emit();
  }
}
