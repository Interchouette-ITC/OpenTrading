// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  alertSoundCatalogEntries,
  alertSoundCatalogTags,
  alertSoundOptionGroups,
  resolveAlertSoundId,
} from './alert-sound-catalog.util';

describe('alert-sound-catalog.util', () => {
  it('exports stable catalog entries', () => {
    const entries = alertSoundCatalogEntries();
    expect(entries.length).toBe(24);
    expect(entries[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        label: expect.any(String),
        description: expect.any(String),
        icon: expect.any(String),
      }),
    );
  });

  it('lists unique sorted tags', () => {
    const tags = alertSoundCatalogTags();
    expect(tags.length).toBeGreaterThan(0);
    expect([...tags].sort((a, b) => a.localeCompare(b))).toEqual(tags);
  });

  it('pre-groups sound options for pickers', () => {
    const groups = alertSoundOptionGroups();
    expect(groups.length).toBeGreaterThan(0);
    const soundCount = groups.reduce(
      (total, group) => total + group.sounds.length,
      0,
    );
    expect(soundCount).toBe(24);
  });

  it('keeps current catalog ids', () => {
    expect(resolveAlertSoundId('tone-01-lumen')).toBe('tone-01-lumen');
  });

  it('falls back for unknown ids', () => {
    expect(resolveAlertSoundId('missing-sound')).toBe('tone-01-lumen');
    expect(resolveAlertSoundId('')).toBe('tone-01-lumen');
  });
});
