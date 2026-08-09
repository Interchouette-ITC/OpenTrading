// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  ALERT_SOUND_CATALOG,
  DEFAULT_ALERT_SOUND_ID,
  alertSoundById,
} from '../constants/alert.constants';

export interface AlertSoundCatalogEntry {
  id: string;
  label: string;
  description: string;
  icon: string;
  tags?: readonly string[];
}

/** Resolves a sound id to a catalog id, or the default when unknown. */
export function resolveAlertSoundId(soundId: string): string {
  const trimmed = soundId.trim();
  if (!trimmed) return DEFAULT_ALERT_SOUND_ID;
  if (alertSoundById(trimmed)) return trimmed;
  return DEFAULT_ALERT_SOUND_ID;
}

/** Catalog entries as plain objects for pickers and exports. */
export function alertSoundCatalogEntries(): readonly AlertSoundCatalogEntry[] {
  return ALERT_SOUND_CATALOG.map(({ id, label, description, icon, tags }) => ({
    id,
    label,
    description,
    icon,
    ...(tags ? { tags } : {}),
  }));
}

export interface AlertSoundOptionGroup {
  label: string;
  sounds: readonly (typeof ALERT_SOUND_CATALOG)[number][];
}

/** Pre-grouped sound options for select pickers (computed once). */
export function alertSoundOptionGroups(): readonly AlertSoundOptionGroup[] {
  const tagged = new Map<string, (typeof ALERT_SOUND_CATALOG)[number][]>();
  const untagged: (typeof ALERT_SOUND_CATALOG)[number][] = [];

  for (const sound of ALERT_SOUND_CATALOG) {
    const firstTag = sound.tags?.[0];
    if (!firstTag) {
      untagged.push(sound);
      continue;
    }
    const list = tagged.get(firstTag) ?? [];
    list.push(sound);
    tagged.set(firstTag, list);
  }

  const groups: AlertSoundOptionGroup[] = [...tagged.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([tag, sounds]) => ({
      label: tag.charAt(0).toUpperCase() + tag.slice(1),
      sounds,
    }));

  if (untagged.length > 0) {
    groups.push({ label: 'Other', sounds: untagged });
  }

  return groups;
}

/** Unique tags across the catalog, sorted for filter chips. */
export function alertSoundCatalogTags(): readonly string[] {
  const tags = new Set<string>();
  for (const sound of ALERT_SOUND_CATALOG) {
    for (const tag of sound.tags ?? []) {
      tags.add(tag);
    }
  }
  return [...tags].sort((a, b) => a.localeCompare(b));
}
