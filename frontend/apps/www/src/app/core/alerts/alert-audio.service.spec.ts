// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { DOCUMENT } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AlertAudioService } from './alert-audio.service';
import { AlertStoreService } from './alert-store.service';

describe('AlertAudioService', () => {
  let service: AlertAudioService;
  const playMock = vi.fn().mockResolvedValue(undefined);
  let audioConstructCount = 0;

  class MockAudio {
    preload = 'auto';
    volume = 1;
    currentTime = 0;
    readyState = HTMLMediaElement.HAVE_FUTURE_DATA;
    play = playMock;
    pause = vi.fn();
    load = vi.fn();
    addEventListener = vi.fn();
    removeEventListener = vi.fn();

    constructor() {
      audioConstructCount += 1;
    }
  }

  beforeEach(() => {
    playMock.mockClear();
    audioConstructCount = 0;
    playMock.mockResolvedValue(undefined);
    vi.stubGlobal('Audio', MockAudio);

    TestBed.configureTestingModule({
      providers: [
        AlertAudioService,
        {
          provide: AlertStoreService,
          useValue: {
            preferences: () => ({
              globalMute: false,
              globalVolume: 0.75,
              pauseWhenHidden: false,
            }),
          },
        },
        {
          provide: DOCUMENT,
          useValue: { hidden: false, defaultView: null },
        },
      ],
    });

    service = TestBed.inject(AlertAudioService);
  });

  it('unlock does not eagerly create audio elements', () => {
    service.unlock();
    expect(playMock).not.toHaveBeenCalled();
    expect(audioConstructCount).toBe(0);
  });

  it('test starts play without waiting for canplay', async () => {
    service.unlock();
    await expect(service.test('tone-01-lumen')).resolves.toBe(true);
    expect(playMock).toHaveBeenCalledTimes(1);
  });

  it('test applies volumeOverride when provided', async () => {
    const instances: MockAudio[] = [];
    class TrackedMockAudio extends MockAudio {
      constructor() {
        super();
        instances.push(this);
      }
    }
    vi.stubGlobal('Audio', TrackedMockAudio);

    service = TestBed.inject(AlertAudioService);
    service.unlock();
    await service.test('tone-01-lumen', { volumeOverride: 0.4 });

    expect(instances[0]?.volume).toBe(0.4);
  });

  it('stopPreview pauses the active preview audio', async () => {
    const pauseMock = vi.fn();
    class MockAudioWithPause extends MockAudio {
      override pause = pauseMock;
    }
    vi.stubGlobal('Audio', MockAudioWithPause);

    service = TestBed.inject(AlertAudioService);
    service.unlock();
    await service.test('tone-01-lumen');

    service.stopPreview();
    expect(pauseMock).toHaveBeenCalled();
  });

  it('playForAlert returns muted when global mute is on', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AlertAudioService,
        {
          provide: AlertStoreService,
          useValue: {
            preferences: () => ({
              globalMute: true,
              globalVolume: 0.75,
              pauseWhenHidden: false,
            }),
          },
        },
        {
          provide: DOCUMENT,
          useValue: { hidden: false, defaultView: null },
        },
      ],
    });
    service = TestBed.inject(AlertAudioService);

    await expect(
      service.playForAlert('tone-01-lumen', { alertId: 'a1' }),
    ).resolves.toEqual({
      played: false,
      skipReason: 'muted',
      soundId: 'tone-01-lumen',
    });
    expect(playMock).not.toHaveBeenCalled();
  });

  it('playForAlert allows two alerts on the same tick', async () => {
    service.unlock();
    const [first, second] = await Promise.all([
      service.playForAlert('tone-01-lumen', { alertId: 'a1' }),
      service.playForAlert('tone-02-cobalt', { alertId: 'a2' }),
    ]);

    expect(first.played).toBe(true);
    expect(second.played).toBe(true);
    expect(playMock).toHaveBeenCalledTimes(2);
    expect(audioConstructCount).toBeGreaterThanOrEqual(2);
  });

  it('playForAlert keeps the audio element until ended', async () => {
    const listeners = new Map<string, Array<() => void>>();
    class ListenerMockAudio extends MockAudio {
      constructor() {
        super();
        this.addEventListener = vi.fn(
          (type: string, listener: EventListenerOrEventListenerObject) => {
            const fn =
              typeof listener === 'function'
                ? (listener as () => void)
                : () => listener.handleEvent(new Event(type));
            const list = listeners.get(type) ?? [];
            list.push(fn);
            listeners.set(type, list);
          },
        );
      }
    }
    vi.stubGlobal('Audio', ListenerMockAudio);
    service = TestBed.inject(AlertAudioService);
    service.unlock();

    await expect(
      service.playForAlert('tone-01-lumen', { alertId: 'a1' }),
    ).resolves.toMatchObject({ played: true });
    expect(service.playingCount()).toBe(1);

    for (const fn of listeners.get('ended') ?? []) {
      fn();
    }
    expect(service.playingCount()).toBe(0);
  });

  it('blockState reports audio_locked before unlock', () => {
    expect(service.blockState().blockReason).toBe('audio_locked');
    service.unlock();
    expect(service.blockState().blockReason).toBeNull();
  });
});
