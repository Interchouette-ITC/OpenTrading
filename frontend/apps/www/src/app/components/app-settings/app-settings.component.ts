// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from '../modal/modal.component';
import { SectionHeaderColorFieldComponent } from '../section-header-color-field/section-header-color-field.component';
import { SectionHeaderPaletteCoordinator } from '../section-header-color-field/section-header-palette.coordinator';
import type {
  AppTheme,
  ClockDisplayMode,
  ThemeMode,
} from '../../core/constants/first-load.defaults';
import { DEFAULT_CHROME_SURFACE } from '../../core/constants/first-load.defaults';
import { CLOCK_TIME_ZONE_SUGGESTIONS } from '../../core/constants/clock-timezones.constants';
import { DisplaySettingsService } from '../../core/shell/display-settings.service';
import { ClockDisplayService } from '../../core/shell/clock-display.service';
import { ThemeService } from '../../core/shell/theme.service';
import { normalizeChromeHex } from '../../core/shell/chrome-color.util';
import { AlertStoreService } from '../../core/alerts/alert-store.service';
import { AlertAudioService } from '../../core/alerts/alert-audio.service';
import { isValidIanaTimeZone } from '../../core/shell/clock-timezone.util';
import { DEFAULT_ALERT_SOUND_ID } from '../../core/constants/alert.constants';
import {
  ALERT_VOLUME_TICKS,
  formatAlertVolumePercent,
  snapAlertVolume,
} from '../../core/alerts/alert-volume.util';

/** Settings tab id. */
type AppSettingsTab = 'theme' | 'clock' | 'alerts';

/** AppSettingsComponent — public API. */
@Component({
  selector: 'app-app-settings',
  standalone: true,
  imports: [ModalComponent, FormsModule, SectionHeaderColorFieldComponent],
  templateUrl: './app-settings.component.html',
  styleUrl: './app-settings.component.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppSettingsComponent {
  readonly isOpen = input.required<boolean>();
  readonly closed = output<void>();

  protected readonly displaySettings = inject(DisplaySettingsService);
  protected readonly clockDisplay = inject(ClockDisplayService);
  protected readonly themeService = inject(ThemeService);
  private readonly alertStore = inject(AlertStoreService);
  private readonly alertAudio = inject(AlertAudioService);
  private readonly sectionHeaderPalette = inject(
    SectionHeaderPaletteCoordinator,
  );

  protected readonly activeTab = signal<AppSettingsTab>('theme');
  protected readonly alertPreferences = this.alertStore.preferences;
  protected readonly volumeTicks = ALERT_VOLUME_TICKS;

  protected readonly defaultVolumePercent = computed(() =>
    formatAlertVolumePercent(this.alertPreferences().globalVolume),
  );

  protected readonly timeZoneSuggestions = CLOCK_TIME_ZONE_SUGGESTIONS;
  protected readonly customTimeZoneDraft = signal('');

  protected readonly customTimeZoneHint = computed(() =>
    this.clockDisplay.customTimeZoneHint(this.customTimeZoneDraft()),
  );

  protected readonly darkChromeValue = computed(
    () =>
      this.displaySettings.chromeColor()?.dark ?? DEFAULT_CHROME_SURFACE.dark,
  );

  protected readonly lightChromeValue = computed(
    () =>
      this.displaySettings.chromeColor()?.light ?? DEFAULT_CHROME_SURFACE.light,
  );

  protected readonly hasDarkChromeOverride = computed(
    () => !!this.displaySettings.chromeColor()?.dark,
  );

  protected readonly hasLightChromeOverride = computed(
    () => !!this.displaySettings.chromeColor()?.light,
  );

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      if (!this.isOpen()) {
        this.sectionHeaderPalette.closeAll();
        this.activeTab.set('theme');
        return;
      }
      this.customTimeZoneDraft.set(this.displaySettings.clockTimeZone() ?? '');
    });
  }

  protected setActiveTab(tab: AppSettingsTab): void {
    if (this.activeTab() === tab) return;
    this.sectionHeaderPalette.closeAll();
    this.activeTab.set(tab);
  }

  protected onThemeModeChange(mode: ThemeMode): void {
    this.themeService.setThemeMode(mode);
  }

  protected onLightStartChange(value: string): void {
    this.themeService.setSchedule(value, this.displaySettings.darkStart());
  }

  protected onDarkStartChange(value: string): void {
    this.themeService.setSchedule(this.displaySettings.lightStart(), value);
  }

  protected onSectionHeaderColor(theme: AppTheme, value: string): void {
    const hex = normalizeChromeHex(value);
    if (!hex) return;
    this.displaySettings.setChromeColor(theme, hex);
  }

  protected resetChromeColor(theme: AppTheme): void {
    this.displaySettings.setChromeColor(theme, null);
  }

  protected onClockModeChange(mode: ClockDisplayMode): void {
    if (mode === 'custom') {
      const existing = this.displaySettings.clockTimeZone()?.trim();
      const draft = this.customTimeZoneDraft().trim();
      const browserTz =
        typeof Intl !== 'undefined'
          ? Intl.DateTimeFormat().resolvedOptions().timeZone
          : undefined;
      const timeZone =
        draft && isValidIanaTimeZone(draft)
          ? draft
          : existing && isValidIanaTimeZone(existing)
            ? existing
            : browserTz && isValidIanaTimeZone(browserTz)
              ? browserTz
              : 'UTC';
      this.displaySettings.updateSettings({
        clockMode: 'custom',
        clockTimeZone: timeZone,
      });
      this.customTimeZoneDraft.set(timeZone);
      return;
    }
    this.displaySettings.updateSettings({
      clockMode: mode,
      clockTimeZone: undefined,
    });
  }

  protected onCustomTimeZoneInput(value: string): void {
    this.customTimeZoneDraft.set(value);
    const trimmed = value.trim();
    if (!trimmed || !isValidIanaTimeZone(trimmed)) return;
    this.displaySettings.updateSettings({
      clockMode: 'custom',
      clockTimeZone: trimmed,
    });
  }

  protected toggleMuteAll(): void {
    this.alertAudio.unlock();
    const prefs = this.alertPreferences();
    this.alertStore.updatePreferences({ globalMute: !prefs.globalMute });
  }

  protected onDefaultVolumeInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = Number.parseFloat(input.value);
    if (!Number.isFinite(value)) return;
    this.alertStore.updatePreferences({
      globalVolume: snapAlertVolume(value),
    });
  }

  protected previewDefaultVolume(): void {
    this.alertAudio.unlock();
    void this.alertAudio.test(DEFAULT_ALERT_SOUND_ID, {
      volumeOverride: this.alertPreferences().globalVolume,
    });
  }

  protected togglePauseWhenHidden(): void {
    const prefs = this.alertPreferences();
    this.alertStore.updatePreferences({
      pauseWhenHidden: !prefs.pauseWhenHidden,
    });
  }

  protected onClose(): void {
    this.closed.emit();
  }
}
