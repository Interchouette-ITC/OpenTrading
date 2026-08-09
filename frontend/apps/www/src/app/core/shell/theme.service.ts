// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  DestroyRef,
  Injectable,
  NgZone,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { interval } from 'rxjs';
import {
  type AppTheme,
  type ThemeMode,
} from '../constants/first-load.defaults';
import { applyChromeSurfaceVars } from './chrome-color.util';
import { resolveEffectiveTheme } from './display-settings-storage.util';
import { DisplaySettingsService } from './display-settings.service';

const THEME_COLOR_META: Record<AppTheme, string> = {
  dark: '#1e222d',
  light: '#ffffff',
};

const SCHEDULE_TICK_MS = 60_000;

/** Persists and applies document-level dark/light theme and chrome surface vars. */
@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly displaySettings = inject(DisplaySettingsService);
  private readonly ngZone = inject(NgZone);
  private readonly destroyRef = inject(DestroyRef);
  private readonly scheduleNow = signal(new Date());

  readonly effectiveTheme = computed<AppTheme>(() =>
    resolveEffectiveTheme(this.displaySettings.settings(), this.scheduleNow()),
  );

  /** Alias for consumers expecting theme(). */
  readonly theme = this.effectiveTheme;

  readonly isDark = computed(() => this.effectiveTheme() === 'dark');
  readonly isLight = computed(() => this.effectiveTheme() === 'light');
  readonly isAuto = computed(() => this.displaySettings.themeMode() === 'auto');

  /** Constructs the instance. */
  constructor() {
    effect(() => {
      const theme = this.effectiveTheme();
      const chromeHex = this.displaySettings.chromeColor()?.[theme];
      // Chrome first, then data-theme — avoid a frame on old chrome + new theme.
      this.applyDocumentTheme(theme, chromeHex);
    });

    if (typeof window !== 'undefined') {
      interval(SCHEDULE_TICK_MS)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe(() => {
          this.ngZone.run(() => this.scheduleNow.set(new Date()));
        });
    }
  }

  /** Initializes display settings and applies the current theme. */
  initialize(): void {
    this.displaySettings.initialize();
    this.scheduleNow.set(new Date());
    const theme = this.effectiveTheme();
    this.applyDocumentTheme(theme, this.displaySettings.chromeColor()?.[theme]);
  }

  /** Sets theme mode. */
  setThemeMode(mode: ThemeMode): void {
    this.displaySettings.updateSettings({ themeMode: mode });
  }

  /** Sets schedule. */
  setSchedule(lightStart: string, darkStart: string): void {
    this.displaySettings.updateSettings({ lightStart, darkStart });
  }

  /** Toggles theme. */
  toggleTheme(): void {
    const next: AppTheme = this.effectiveTheme() === 'dark' ? 'light' : 'dark';
    this.displaySettings.updateSettings({ themeMode: next });
  }

  /**
   * Applies chrome vars then `data-theme`, suppressing CSS transitions so
   * selected/hover chrome does not interpolate from the previous theme.
   */
  private applyDocumentTheme(
    theme: AppTheme,
    chromeHex: string | undefined,
  ): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.classList.add('theme-switching');
    applyChromeSurfaceVars(root, theme, chromeHex);
    root.dataset['theme'] = theme;
    root.style.colorScheme = theme;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', THEME_COLOR_META[theme]);
    }
    // Drop the suppress flag after paint so hover transitions work again.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        root.classList.remove('theme-switching');
      });
    });
  }
}
