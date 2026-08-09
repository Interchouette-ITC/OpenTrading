// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DOCUMENT } from '@angular/common';
import { Injectable, computed, inject, signal } from '@angular/core';
import { alertSoundUrl } from '../constants/alert.constants';
import type { AlertAudioSkipReason } from '../types/alert.types';
import { resolveAlertSoundId } from './alert-sound-catalog.util';
import { otDebug } from '../logging';
import { AlertStoreService } from './alert-store.service';

export interface AlertAudioPlayOptions {
  /** Bypass mute/hidden checks (UI test buttons). */
  force?: boolean;
  volumeOverride?: number;
}

export interface AlertPlayForAlertOptions {
  alertId: string;
  volumeOverride?: number;
}

export interface AlertPlayOutcome {
  played: boolean;
  skipReason?: AlertAudioSkipReason;
  soundId: string;
}

export interface AlertAudioBlockState {
  globalMute: boolean;
  pauseWhenHidden: boolean;
  tabHidden: boolean;
  audioLocked: boolean;
  blockReason: AlertAudioSkipReason | null;
}

/** Loads and plays alert sound assets. */
@Injectable({
  providedIn: 'root',
})
export class AlertAudioService {
  private readonly document = inject(DOCUMENT);
  private readonly alertStore = inject(AlertStoreService);

  private readonly unlocked = signal(false);
  private readonly tabHidden = signal(this.readTabHidden());
  private activePreviewAudio: HTMLAudioElement | null = null;
  private globalUnlockAttached = false;
  /** Strong refs so the browser does not GC elements mid-playback. */
  private readonly playingAudios = new Set<HTMLAudioElement>();
  /** Keeps preload elements alive for HTTP/media cache warming. */
  private readonly preloadedByUrl = new Map<string, HTMLAudioElement>();

  /** Live view of what is blocking alert sounds. */
  readonly blockState = computed((): AlertAudioBlockState => {
    const prefs = this.alertStore.preferences();
    const tabHidden = this.tabHidden();
    const globalMute = prefs.globalMute;
    const pauseWhenHidden = prefs.pauseWhenHidden;
    const audioLocked = !this.unlocked();

    let blockReason: AlertAudioSkipReason | null = null;
    if (globalMute) {
      blockReason = 'muted';
    } else if (pauseWhenHidden && tabHidden) {
      blockReason = 'tab_hidden';
    } else if (audioLocked) {
      blockReason = 'audio_locked';
    }

    return {
      globalMute,
      pauseWhenHidden,
      tabHidden,
      audioLocked,
      blockReason,
    };
  });

  /** Marks audio as allowed after a user gesture. */
  unlock(): void {
    this.unlocked.set(true);
  }

  /** Returns whether a user gesture has unlocked playback. */
  isUnlocked(): boolean {
    return this.unlocked();
  }

  /** Attaches one-time document listeners; first gesture unlocks playback. */
  ensureGlobalUnlock(): void {
    if (this.globalUnlockAttached) {
      return;
    }
    this.globalUnlockAttached = true;
    const doc = this.document;
    const win = doc.defaultView;
    const unlockOnce = (): void => {
      this.unlock();
    };
    doc.addEventListener('pointerdown', unlockOnce, {
      once: true,
      passive: true,
    });
    doc.addEventListener('keydown', unlockOnce, { once: true });
    win?.addEventListener('visibilitychange', () => {
      this.tabHidden.set(this.readTabHidden());
    });
  }

  /** Warms HTTP cache for catalog sounds referenced by enabled alerts. */
  preloadSoundIds(soundIds: readonly string[]): void {
    for (const soundId of soundIds) {
      const resolvedId = resolveAlertSoundId(soundId);
      const url = alertSoundUrl(resolvedId);
      if (!url || this.preloadedByUrl.has(url)) continue;
      const audio = new Audio(url);
      audio.preload = 'auto';
      audio.load();
      this.preloadedByUrl.set(url, audio);
    }
  }

  /** Number of in-flight playback elements (tests / diagnostics). */
  playingCount(): number {
    return this.playingAudios.size;
  }

  /** Stops the active preview playback from UI test actions. */
  stopPreview(): void {
    if (!this.activePreviewAudio) return;
    const audio = this.activePreviewAudio;
    audio.pause();
    try {
      audio.currentTime = 0;
    } catch {
      // Ignore if the element is not seekable yet.
    }
    this.releasePlaying(audio);
    this.activePreviewAudio = null;
  }

  /**
   * Plays a catalog sound for UI previews.
   * Starts `play()` immediately so the call stays in the user-gesture turn.
   */
  play(soundId: string, options: AlertAudioPlayOptions = {}): boolean {
    const resolvedId = resolveAlertSoundId(soundId);
    const prefs = this.alertStore.preferences();
    if (!options.force) {
      if (prefs.globalMute) return false;
      if (prefs.pauseWhenHidden && this.tabHidden()) return false;
    }

    const url = alertSoundUrl(resolvedId);
    if (!url) return false;

    const volume = clampVolume(
      options.volumeOverride !== undefined
        ? options.volumeOverride
        : prefs.globalVolume,
    );
    const audio = this.createPlayableAudio(url, volume);
    this.retainUntilSettled(audio);

    void audio.play().then(
      () => {
        this.unlocked.set(true);
      },
      (err: unknown) => {
        this.releasePlaying(audio);
        const message = err instanceof Error ? err.message : String(err);
        otDebug('ot:alert:audio', `play failed for ${resolvedId}: ${message}`);
      },
    );
    return true;
  }

  /**
   * Plays an alert sound and waits for the browser result.
   * Uses a fresh Audio element so concurrent alerts do not cut each other.
   */
  async playForAlert(
    soundId: string,
    options: AlertPlayForAlertOptions,
  ): Promise<AlertPlayOutcome> {
    const resolvedId = resolveAlertSoundId(soundId);
    const prefs = this.alertStore.preferences();

    if (prefs.globalMute) {
      otDebug(
        'ot:alert:audio',
        `skip muted alert=${options.alertId} sound=${resolvedId}`,
      );
      return { played: false, skipReason: 'muted', soundId: resolvedId };
    }
    if (prefs.pauseWhenHidden && this.tabHidden()) {
      otDebug(
        'ot:alert:audio',
        `skip tab hidden alert=${options.alertId} sound=${resolvedId}`,
      );
      return { played: false, skipReason: 'tab_hidden', soundId: resolvedId };
    }

    const url = alertSoundUrl(resolvedId);
    if (!url) {
      otDebug(
        'ot:alert:audio',
        `skip missing sound alert=${options.alertId} id=${resolvedId}`,
      );
      return {
        played: false,
        skipReason: 'missing_sound',
        soundId: resolvedId,
      };
    }

    const volume = clampVolume(
      options.volumeOverride !== undefined
        ? options.volumeOverride
        : prefs.globalVolume,
    );
    const audio = this.createPlayableAudio(url, volume);
    this.retainUntilSettled(audio);

    try {
      await audio.play();
      this.unlocked.set(true);
      otDebug(
        'ot:alert:audio',
        `emitted alert=${options.alertId} sound=${resolvedId}`,
      );
      return { played: true, soundId: resolvedId };
    } catch (err: unknown) {
      this.releasePlaying(audio);
      const message = err instanceof Error ? err.message : String(err);
      const skipReason = isNotAllowedError(err)
        ? 'audio_locked'
        : 'play_failed';
      otDebug(
        'ot:alert:audio',
        `play failed alert=${options.alertId} sound=${resolvedId}: ${message}`,
      );
      return { played: false, skipReason, soundId: resolvedId };
    }
  }

  /**
   * Previews a sound from a UI click.
   * Calls `play()` before any await so autoplay stays in the user-gesture turn.
   */
  async test(
    soundId: string,
    options: Pick<AlertAudioPlayOptions, 'volumeOverride'> = {},
  ): Promise<boolean> {
    this.unlock();
    this.stopPreview();

    const resolvedId = resolveAlertSoundId(soundId);
    const prefs = this.alertStore.preferences();
    if (prefs.globalMute) return false;

    const url = alertSoundUrl(resolvedId);
    if (!url) return false;

    const volume = clampVolume(
      options.volumeOverride !== undefined
        ? options.volumeOverride
        : prefs.globalVolume,
    );
    const audio = this.createPlayableAudio(url, volume);
    this.activePreviewAudio = audio;
    this.retainUntilSettled(audio);

    try {
      await audio.play();
      return true;
    } catch (err: unknown) {
      this.releasePlaying(audio);
      if (this.activePreviewAudio === audio) {
        this.activePreviewAudio = null;
      }
      const message = err instanceof Error ? err.message : String(err);
      otDebug(
        'ot:alert:audio',
        `test play failed for ${resolvedId}: ${message}`,
      );
      return false;
    }
  }

  private createPlayableAudio(url: string, volume: number): HTMLAudioElement {
    const audio = new Audio(url);
    audio.preload = 'auto';
    audio.volume = volume;
    return audio;
  }

  private retainUntilSettled(audio: HTMLAudioElement): void {
    this.playingAudios.add(audio);
    const release = (): void => {
      this.releasePlaying(audio);
      audio.removeEventListener('ended', release);
      audio.removeEventListener('error', release);
    };
    audio.addEventListener('ended', release);
    audio.addEventListener('error', release);
  }

  private releasePlaying(audio: HTMLAudioElement): void {
    this.playingAudios.delete(audio);
  }

  private readTabHidden(): boolean {
    return this.document.hidden ?? false;
  }
}

function clampVolume(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function isNotAllowedError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  return err.name === 'NotAllowedError' || /not allowed/i.test(err.message);
}
