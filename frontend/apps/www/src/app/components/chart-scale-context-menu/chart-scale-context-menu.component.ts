// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  input,
  output,
  viewChild,
  ElementRef,
  AfterViewChecked,
  ChangeDetectionStrategy,
  signal,
} from '@angular/core';
import { CssVarsDirective } from '../../core/directives/css-vars.directive';
import { PX_PER_REM } from '../../core/constants/chart.constants';

/** ChartScaleContextMenuComponent — public API. */
@Component({
  selector: 'app-chart-scale-context-menu',
  standalone: true,
  imports: [CssVarsDirective],
  templateUrl: './chart-scale-context-menu.component.html',
  styleUrl: './chart-scale-context-menu.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChartScaleContextMenuComponent implements AfterViewChecked {
  private readonly wrapperRef =
    viewChild<ElementRef<HTMLDivElement>>('wrapperRef');
  private lastPosition = { x: -1, y: -1 };

  readonly open = input<boolean>(false);
  readonly position = input<{ x: number; y: number }>({ x: 0, y: 0 });
  readonly showLock = input<boolean>(false);
  readonly locked = input<boolean>(false);

  readonly auto = output<void>();
  readonly snapshot = output<void>();
  readonly resetScale = output<void>();
  readonly lock = output<void>();

  protected readonly menuCssVars = signal<Record<`--${string}`, string>>({
    '--menu-left': '0rem',
    '--menu-top': '0rem',
  });

  /** Lifecycle: ngAfterViewChecked. */
  ngAfterViewChecked(): void {
    if (!this.open()) return;
    const pos = this.position();
    if (pos.x === this.lastPosition.x && pos.y === this.lastPosition.y) return;
    this.lastPosition = { x: pos.x, y: pos.y };
    const el = this.wrapperRef()?.nativeElement;
    if (!el) return;
    const padding = 0.5 * PX_PER_REM;
    const maxX = window.innerWidth - el.offsetWidth - padding;
    const maxY = window.innerHeight - el.offsetHeight - padding;
    const left = Math.min(pos.x, Math.max(padding, maxX));
    const top = Math.min(pos.y, Math.max(padding, maxY));
    this.menuCssVars.set({
      '--menu-left': `${left / PX_PER_REM}rem`,
      '--menu-top': `${top / PX_PER_REM}rem`,
    });
  }

  /** Handles keydown. */
  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
    }
  }

  /** Focus the menu root (not a row); avoids painting the first item as selected. */
  focusFirstItem(): void {
    setTimeout(() => {
      this.wrapperRef()?.nativeElement?.focus();
    }, 0);
  }
}
