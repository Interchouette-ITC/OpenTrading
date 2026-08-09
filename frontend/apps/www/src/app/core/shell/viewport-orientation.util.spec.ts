// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it, beforeEach } from 'vitest';
import {
  oppositeOrientation,
  viewportOrientation,
} from './viewport-orientation.util';
import {
  readOrientationFlag,
  writeOrientationFlag,
} from './orientation-expand-storage.util';

function installMemoryLocalStorage(): void {
  const data = new Map<string, string>();
  const mem = {
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    setItem: (key: string, value: string) => {
      data.set(key, String(value));
    },
    removeItem: (key: string) => {
      data.delete(key);
    },
    clear: () => data.clear(),
    get length() {
      return data.size;
    },
    key: (i: number) => [...data.keys()][i] ?? null,
  };
  Object.defineProperty(globalThis, 'localStorage', {
    value: mem,
    configurable: true,
  });
}

describe('viewportOrientation', () => {
  it('treats wider-or-equal as landscape', () => {
    expect(viewportOrientation(1920, 966)).toBe('landscape');
    expect(viewportOrientation(1000, 1000)).toBe('landscape');
  });

  it('treats taller as portrait', () => {
    expect(viewportOrientation(1080, 1796)).toBe('portrait');
  });

  it('oppositeOrientation flips', () => {
    expect(oppositeOrientation('landscape')).toBe('portrait');
    expect(oppositeOrientation('portrait')).toBe('landscape');
  });
});

describe('orientation expand flags', () => {
  const KEY = 'open-trading.test.orient-flag';

  beforeEach(() => {
    installMemoryLocalStorage();
  });

  it('ignores bare 1/0 and uses default', () => {
    localStorage.setItem(KEY, '1');
    expect(readOrientationFlag(KEY, false, 'landscape')).toBe(false);
    expect(readOrientationFlag(KEY, true, 'portrait')).toBe(true);
  });

  it('reads and writes per orientation side', () => {
    localStorage.removeItem(KEY);
    writeOrientationFlag(KEY, true, 'landscape');
    writeOrientationFlag(KEY, false, 'portrait');
    expect(readOrientationFlag(KEY, false, 'landscape')).toBe(true);
    expect(readOrientationFlag(KEY, true, 'portrait')).toBe(false);
    const raw = JSON.parse(localStorage.getItem(KEY)!) as {
      landscape: string;
      portrait: string;
    };
    expect(raw.landscape).toBe('1');
    expect(raw.portrait).toBe('0');
  });
});
