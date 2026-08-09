// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { AlertStoreService } from '../../core/alerts/alert-store.service';
import { AlertAudioService } from '../../core/alerts/alert-audio.service';

/**
 * Alerts title, count, and mute controls for the widgetbar chrome row.
 */
@Component({
  selector: 'app-alert-chrome-header',
  templateUrl: './alert-chrome-header.component.html',
  styleUrl: './alert-chrome-header.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertChromeHeaderComponent {
  private readonly alertStore = inject(AlertStoreService);
  private readonly alertAudio = inject(AlertAudioService);

  protected readonly preferences = this.alertStore.preferences;
  private readonly candleAlerts = this.alertStore.candleSoundAlerts;

  protected readonly enabledCandleCount = computed(
    () => this.candleAlerts().filter((alert) => alert.enabled).length,
  );

  protected readonly totalCandleCount = computed(
    () => this.candleAlerts().length,
  );

  protected readonly alertCountLabel = computed(
    () => `${this.enabledCandleCount()}/${this.totalCandleCount()}`,
  );

  /** Toggles global mute and unlocks audio. */
  protected toggleMute(): void {
    this.alertAudio.unlock();
    const prefs = this.preferences();
    this.alertStore.updatePreferences({ globalMute: !prefs.globalMute });
  }
}
