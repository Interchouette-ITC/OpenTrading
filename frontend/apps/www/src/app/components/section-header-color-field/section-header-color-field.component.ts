// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { AppTheme } from '../../core/constants/first-load.defaults';
import {
  normalizeChromeHex,
  SECTION_HEADER_SWATCHES,
} from '../../core/shell/chrome-color.util';
import { SectionHeaderPaletteCoordinator } from './section-header-palette.coordinator';

/** One theme’s section-header color picker with optional absolute palette. */
@Component({
  selector: 'app-section-header-color-field',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './section-header-color-field.component.html',
  styleUrl: './section-header-color-field.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SectionHeaderColorFieldComponent {
  private readonly hostRef = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly paletteUi = inject(SectionHeaderPaletteCoordinator);

  /** Theme this field edits. */
  readonly theme = input.required<AppTheme>();
  /** Row label text. */
  readonly label = input.required<string>();
  /** Current `#rrggbb` value (default or override). */
  readonly value = input.required<string>();
  /** True when a custom override is stored for this theme. */
  readonly hasOverride = input.required<boolean>();
  /** Prefix for input `id` attributes (also the palette exclusive-open key). */
  readonly inputIdPrefix = input.required<string>();

  readonly colorChange = output<string>();
  readonly cleared = output<void>();

  protected readonly swatches = SECTION_HEADER_SWATCHES;
  protected readonly hexDraft = signal('');
  protected readonly paletteOpen = computed(() =>
    this.paletteUi.isOpen(this.inputIdPrefix()),
  );

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      this.hexDraft.set(this.value());
    });

    const onDocPointerDownCapture = (event: PointerEvent): void => {
      const id = this.inputIdPrefix();
      if (!this.paletteUi.isOpen(id)) return;

      const target = event.target;
      if (!(target instanceof Node)) return;

      // Only real controls + open palette capture hits (see SCSS pointer-events).
      // Empty full-width wrappers must not count as “inside”.
      if (this.isInsideInteractiveUi(target)) return;

      this.paletteUi.close(id);

      if (
        target instanceof Element &&
        !target.closest('app-section-header-color-field')
      ) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    // Capture: modal content stopPropagation blocks bubble `document:click`.
    document.addEventListener('pointerdown', onDocPointerDownCapture, true);
    this.destroyRef.onDestroy(() => {
      document.removeEventListener(
        'pointerdown',
        onDocPointerDownCapture,
        true,
      );
    });
  }

  /** True when `target` is in a color control or the open palette. */
  private isInsideInteractiveUi(target: Node): boolean {
    const root = this.hostRef.nativeElement;
    if (root.querySelector('.shcf__palette--open')?.contains(target)) {
      return true;
    }
    // Color-row box itself is excluded — empty flex space above the palette.
    for (const el of Array.from(
      root.querySelectorAll('.shcf__color-row > *'),
    )) {
      if ((el as Element).contains(target)) return true;
    }
    return false;
  }

  protected togglePalette(): void {
    this.paletteUi.toggle(this.inputIdPrefix());
  }

  protected onColorInput(value: string): void {
    const hex = normalizeChromeHex(value);
    if (!hex) return;
    this.hexDraft.set(hex);
    this.colorChange.emit(hex);
  }

  protected onHexInput(value: string): void {
    this.hexDraft.set(value);
    const hex = normalizeChromeHex(value);
    if (!hex) return;
    this.colorChange.emit(hex);
  }

  protected onSwatch(swatch: string): void {
    const hex = normalizeChromeHex(swatch);
    if (!hex) return;
    this.hexDraft.set(hex);
    this.colorChange.emit(hex);
  }

  protected isSwatchSelected(swatch: string): boolean {
    return this.value() === swatch;
  }

  protected onReset(): void {
    this.paletteUi.close(this.inputIdPrefix());
    this.cleared.emit();
  }
}
