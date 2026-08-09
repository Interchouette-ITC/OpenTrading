// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { alertSoundById } from '../../../core/constants/alert.constants';
import { alertSoundOptionGroups } from '../../../core/alerts/alert-sound-catalog.util';
import {
  ALERT_VOLUME_TICKS,
  formatAlertVolumePercent,
  snapAlertVolume,
} from '../../../core/alerts/alert-volume.util';
import { AlertAudioService } from '../../../core/alerts/alert-audio.service';
import { AlertSoundIconComponent } from '../../alert-sound-icon/alert-sound-icon.component';

/** AlertSoundPickerComponent — public API. */
@Component({
  selector: 'app-alert-sound-picker',
  imports: [CommonModule, AlertSoundIconComponent],
  templateUrl: './alert-sound-picker.component.html',
  styleUrl: './alert-sound-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertSoundPickerComponent {
  private readonly alertAudio = inject(AlertAudioService);

  readonly label = input.required<string>();
  readonly soundId = input.required<string>();
  readonly showEnable = input(false);
  readonly enabled = input(true);
  readonly volume = input<number>();
  readonly showVolume = input(true);

  readonly soundIdChange = output<string>();
  readonly enabledChange = output<boolean>();
  readonly volumeChange = output<number>();

  protected readonly optionGroups = alertSoundOptionGroups();
  protected readonly volumeTicks = ALERT_VOLUME_TICKS;

  protected readonly volumePercent = computed(() => {
    const vol = this.volume();
    return vol !== undefined ? formatAlertVolumePercent(vol) : 0;
  });

  protected readonly rowActive = computed(
    () => !this.showEnable() || this.enabled(),
  );

  protected onSelect(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.soundIdChange.emit(value);
  }

  protected onEnabledChange(event: Event): void {
    this.enabledChange.emit((event.target as HTMLInputElement).checked);
  }

  protected onVolumeInput(event: Event): void {
    const value = Number.parseFloat((event.target as HTMLInputElement).value);
    if (!Number.isFinite(value)) return;
    this.volumeChange.emit(snapAlertVolume(value));
  }

  protected preview(): void {
    const vol = this.volume();
    void this.alertAudio.test(
      this.soundId(),
      vol !== undefined ? { volumeOverride: vol } : {},
    );
  }

  protected selectedIconId(): string {
    return alertSoundById(this.soundId())?.icon ?? 'ring';
  }
}
