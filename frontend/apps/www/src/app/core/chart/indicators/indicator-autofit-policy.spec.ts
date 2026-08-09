// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  deferIndicatorPolicyYUntilSettle,
  resolveIndicatorIntervalSticky,
} from './indicator-autofit-policy';

describe('indicator autofit policy', () => {
  describe('resolveIndicatorIntervalSticky', () => {
    it('clears sticky when interval changes (no usesInterval required)', () => {
      expect(resolveIndicatorIntervalSticky('4h', '1d', '1d')).toEqual({
        interval: '1d',
        clearSticky: true,
      });
    });

    it('clears sticky for MACD-style interval inputs', () => {
      expect(resolveIndicatorIntervalSticky('15m', '4h', '1d')).toEqual({
        interval: '4h',
        clearSticky: true,
      });
    });

    it('does not clear when interval is unchanged', () => {
      expect(resolveIndicatorIntervalSticky('4h', '4h', '1d')).toEqual({
        interval: '4h',
        clearSticky: false,
      });
    });

    it('uses default when next interval is omitted', () => {
      expect(resolveIndicatorIntervalSticky('4h', undefined, '1d')).toEqual({
        interval: '1d',
        clearSticky: true,
      });
    });
  });

  describe('deferIndicatorPolicyYUntilSettle', () => {
    it('defers during active load so fit runs once at settle', () => {
      expect(deferIndicatorPolicyYUntilSettle(true)).toBe(true);
    });

    it('does not defer outside load (live full apply)', () => {
      expect(deferIndicatorPolicyYUntilSettle(false)).toBe(false);
    });
  });
});
