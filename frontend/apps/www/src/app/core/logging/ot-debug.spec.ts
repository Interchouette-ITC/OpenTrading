// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import debug from 'debug';
import {
  disableOtNamespaces,
  enableOtNamespaces,
  isOtNamespaceEnabled,
  otDebug,
} from './ot-debug';

describe('ot-debug', () => {
  let previousDebugLog: typeof debug.log;

  beforeEach(() => {
    previousDebugLog = debug.log;
    disableOtNamespaces(
      'ot:boot',
      'ot:alert',
      'ot:alert:audio',
      'ot:pattern:turn',
      'ot:pattern:export',
      'ot:load',
      'ot:sync',
      'ot:viewport',
      'ot:paint',
      'ot:other',
      'ot:timing',
      'ot:screenshot',
    );
  });

  afterEach(() => {
    debug.log = previousDebugLog;
    disableOtNamespaces(
      'ot:boot',
      'ot:alert',
      'ot:alert:audio',
      'ot:pattern:turn',
      'ot:pattern:export',
      'ot:load',
      'ot:sync',
      'ot:viewport',
      'ot:paint',
      'ot:other',
      'ot:timing',
      'ot:screenshot',
    );
  });

  it('stays quiet until the namespace is enabled', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    otDebug('ot:boot', 'hello');
    expect(logSpy).not.toHaveBeenCalled();
    expect(isOtNamespaceEnabled('ot:boot')).toBe(false);
    logSpy.mockRestore();
  });

  it('logs after enableOtNamespaces', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    enableOtNamespaces('ot:boot');
    expect(isOtNamespaceEnabled('ot:boot')).toBe(true);
    otDebug('ot:boot', 'hello');
    expect(logSpy).toHaveBeenCalled();
    const first = String(logSpy.mock.calls[0]?.[0] ?? '');
    expect(first).toContain('[ot:boot]');
    expect(first).toContain('hello');
    logSpy.mockRestore();
  });

  it('preserves other namespaces when enabling another', () => {
    enableOtNamespaces('ot:boot');
    enableOtNamespaces('ot:alert');
    expect(isOtNamespaceEnabled('ot:boot')).toBe(true);
    expect(isOtNamespaceEnabled('ot:alert')).toBe(true);
    disableOtNamespaces('ot:boot');
    expect(isOtNamespaceEnabled('ot:boot')).toBe(false);
    expect(isOtNamespaceEnabled('ot:alert')).toBe(true);
  });
});
