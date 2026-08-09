// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  input,
  output,
  viewChild,
  ElementRef,
  ChangeDetectionStrategy,
  effect,
  signal,
  inject,
} from '@angular/core';
import { ChartScaleContextMenuComponent } from '../chart-scale-context-menu/chart-scale-context-menu.component';
import { ChartLoadCoordinatorService } from '../../core/chart/load/chart-load-coordinator.service';

/** ChartShellComponent — public API. */
@Component({
  selector: 'app-chart-shell',
  standalone: true,
  imports: [ChartScaleContextMenuComponent],
  templateUrl: './chart-shell.component.html',
  styleUrl: './chart-shell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChartShellComponent {
  private readonly loadCoordinator = inject(ChartLoadCoordinatorService);

  readonly loading = input<boolean>(false);
  readonly error = input<boolean>(false);
  /** True when the pane has series/candles to show (drives first-paint fade). */
  readonly hasData = input<boolean>(false);
  readonly contextMenuOpen = input<boolean>(false);
  readonly contextMenuPosition = input<{ x: number; y: number }>({
    x: 0,
    y: 0,
  });
  readonly showLock = input<boolean>(false);
  readonly locked = input<boolean>(false);

  readonly contextMenu = output<MouseEvent>();
  readonly auto = output<void>();
  readonly snapshot = output<void>();
  readonly resetScale = output<void>();
  readonly lock = output<void>();

  /** Hide canvas until load settle + policy Y (avoids visible Y jumps). */
  readonly awaiting = signal(false);
  /** First paint after empty wait — shared section fade. */
  readonly enter = signal(false);

  private sawAwaiting = false;

  private readonly contextMenuRef =
    viewChild<ElementRef<HTMLDivElement>>('contextMenuRef');
  private readonly menuComponentRef = viewChild(ChartScaleContextMenuComponent);

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      const loading = this.loading();
      const loadActive = this.loadCoordinator.loadActive();
      const hasData = this.hasData();
      const error = this.error();
      if (loading || loadActive) {
        this.sawAwaiting = true;
        this.awaiting.set(true);
        this.enter.set(false);
        return;
      }
      this.awaiting.set(false);
      if (!error && hasData && this.sawAwaiting) {
        this.enter.set(true);
        this.sawAwaiting = false;
      }
    });
  }

  /** Returns the context menu wrapper element for attaching close listeners. */
  getContextMenuElement(): HTMLDivElement | null {
    const el = this.contextMenuRef()?.nativeElement;
    return el ?? null;
  }

  /** Focuses the first menu item; call after opening the context menu. */
  focusFirstItem(): void {
    this.menuComponentRef()?.focusFirstItem();
  }

  protected onContextMenu(event: MouseEvent): void {
    this.contextMenu.emit(event);
  }
}
