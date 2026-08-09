// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  Component,
  ChangeDetectionStrategy,
  DestroyRef,
  signal,
  inject,
  effect,
  output,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import {
  WatchlistService,
  type WatchlistList,
} from '../../../core/market/watchlist.service';
import { AddListModalComponent } from '../../add-list-modal/add-list-modal.component';

import { getWatchlistColorIndex } from '../../../core/market/watchlist-color.util';

/** WatchlistListSelectorComponent — public API. */
@Component({
  selector: 'app-watchlist-list-selector',
  imports: [CommonModule, AddListModalComponent],
  templateUrl: './watchlist-list-selector.component.html',
  styleUrl: './watchlist-list-selector.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class WatchlistListSelectorComponent {
  readonly listChanged = output<void>();

  private readonly watchlistService = inject(WatchlistService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly dropdownOpen = signal(false);
  protected readonly showDeleteConfirm = signal<number | null>(null);
  protected readonly showAddListModal = signal(false);

  protected readonly lists = this.watchlistService.watchlistLists;
  protected readonly activeListId = this.watchlistService.currentActiveListId;
  protected readonly canAddList = this.watchlistService.canAddList;

  private dropdownClickHandler: ((e: MouseEvent) => void) | null = null;

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      if (this.dropdownOpen()) {
        this.dropdownClickHandler = (e: MouseEvent) => {
          const target = e.target as HTMLElement;
          if (!target.closest('.watchlist-list-selector')) {
            this.dropdownOpen.set(false);
            if (this.dropdownClickHandler) {
              document.removeEventListener('click', this.dropdownClickHandler);
              this.dropdownClickHandler = null;
            }
          }
        };
        setTimeout(() => {
          if (this.dropdownClickHandler) {
            document.addEventListener('click', this.dropdownClickHandler);
          }
        }, 0);
      } else {
        if (this.dropdownClickHandler) {
          document.removeEventListener('click', this.dropdownClickHandler);
          this.dropdownClickHandler = null;
        }
      }
    });
  }

  protected getCurrentListName(): string {
    const activeId = this.activeListId();
    if (activeId === null) return '';
    const list = this.lists().find((l) => l.id === activeId);
    return list?.name ?? '';
  }

  protected getCurrentListColorIndex(): number {
    const activeId = this.activeListId();
    if (activeId === null) return 0;
    const list = this.lists().find((l) => l.id === activeId);
    return list ? this.getListColorIndex(list) : 0;
  }

  protected getListColorIndex(list: WatchlistList): number {
    return getWatchlistColorIndex(list);
  }

  protected toggleDropdown(event: Event): void {
    event.stopPropagation();
    this.dropdownOpen.update((open) => !open);
  }

  protected selectList(listId: number, event: Event): void {
    event.stopPropagation();
    this.watchlistService.setActiveListId(listId);
    this.dropdownOpen.set(false);
    this.listChanged.emit();
  }

  protected requestDeleteList(listId: number, event: Event): void {
    event.stopPropagation();
    this.showDeleteConfirm.set(listId);
  }

  protected listToDeleteName(): string {
    const id = this.showDeleteConfirm();
    if (id === null) return '';
    return this.lists().find((l) => l.id === id)?.name ?? '';
  }

  protected cancelDelete(): void {
    this.showDeleteConfirm.set(null);
  }

  protected confirmDelete(): void {
    const listId = this.showDeleteConfirm();
    if (listId === null) return;
    this.watchlistService
      .deleteList(listId)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.showDeleteConfirm.set(null);
          this.dropdownOpen.set(false);
          this.listChanged.emit();
        },
      });
  }

  protected addNewList(event: Event): void {
    event.stopPropagation();
    if (!this.canAddList()) return;
    this.showAddListModal.set(true);
    this.dropdownOpen.set(false);
  }

  /** Opens add list from sidebar. */
  openAddListFromSidebar(): void {
    if (!this.canAddList()) return;
    this.showAddListModal.set(true);
    this.dropdownOpen.set(false);
  }

  protected closeAddListModal(): void {
    this.showAddListModal.set(false);
  }

  protected onAddListSubmit(nameFromModal: string): void {
    const name = nameFromModal.trim() || `List ${this.lists().length + 1}`;
    const usedColors = new Set(this.lists().map((l) => l.color_index));
    let nextColorIndex = 0;
    for (let i = 0; i < 5; i++) {
      if (!usedColors.has(i)) {
        nextColorIndex = i;
        break;
      }
    }
    this.watchlistService
      .createList(name, nextColorIndex)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (list) => {
          this.watchlistService.setActiveListId(list.id);
          this.closeAddListModal();
          this.listChanged.emit();
        },
      });
  }
}
