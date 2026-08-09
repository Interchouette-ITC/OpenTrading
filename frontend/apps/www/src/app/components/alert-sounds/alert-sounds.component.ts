// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from '../modal/modal.component';
import { AlertSoundIconComponent } from '../alert-sound-icon/alert-sound-icon.component';
import { ALERT_SOUND_CATALOG } from '../../core/constants/alert.constants';
import { AlertAudioService } from '../../core/alerts/alert-audio.service';
import { AlertStoreService } from '../../core/alerts/alert-store.service';
import { AlertSoundsModalService } from '../../core/alerts/alert-sounds-modal.service';
import { alertSoundCatalogTags } from '../../core/alerts/alert-sound-catalog.util';

/** AlertSoundsComponent — public API. */
@Component({
  selector: 'app-alert-sounds',
  standalone: true,
  imports: [CommonModule, FormsModule, ModalComponent, AlertSoundIconComponent],
  templateUrl: './alert-sounds.component.html',
  styleUrl: './alert-sounds.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertSoundsComponent {
  readonly isOpen = input.required<boolean>();
  readonly closed = output<void>();

  private readonly alertAudio = inject(AlertAudioService);
  private readonly alertStore = inject(AlertStoreService);
  private readonly alertSoundsModal = inject(AlertSoundsModalService);

  protected readonly searchQuery = signal('');
  protected readonly selectedTags = signal<readonly string[]>([]);

  protected readonly allTags = alertSoundCatalogTags();
  protected readonly preferences = this.alertStore.preferences;

  protected readonly filteredSounds = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const tags = this.selectedTags();
    return ALERT_SOUND_CATALOG.filter((sound) => {
      if (tags.length > 0) {
        const soundTags = sound.tags ?? [];
        if (!tags.every((tag) => soundTags.includes(tag))) {
          return false;
        }
      }
      if (!query) return true;
      const haystack =
        `${sound.label} ${sound.description} ${(sound.tags ?? []).join(' ')}`.toLowerCase();
      return haystack.includes(query);
    });
  });

  protected onClose(): void {
    this.alertAudio.stopPreview();
    this.closed.emit();
  }

  protected onSearchInput(value: string): void {
    this.searchQuery.set(value);
  }

  protected isTagSelected(tag: string): boolean {
    return this.selectedTags().includes(tag);
  }

  protected toggleTag(tag: string): void {
    this.selectedTags.update((current) =>
      current.includes(tag)
        ? current.filter((item) => item !== tag)
        : [...current, tag],
    );
  }

  protected clearTags(): void {
    this.selectedTags.set([]);
  }

  protected playSound(soundId: string): void {
    this.alertAudio.unlock();
    const modalVolume = this.alertSoundsModal.previewVolume();
    const volume =
      modalVolume !== undefined ? modalVolume : this.preferences().globalVolume;
    void this.alertAudio.test(soundId, { volumeOverride: volume });
  }

  protected formatTags(tags: readonly string[] | undefined): string {
    if (!tags || tags.length === 0) return '';
    return tags.join(', ');
  }
}
