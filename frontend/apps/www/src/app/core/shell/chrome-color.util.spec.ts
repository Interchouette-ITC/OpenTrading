// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { describe, expect, it } from 'vitest';
import {
  applyChromeSurfaceVars,
  chromeContrastText,
  chromeSurfaceDeclines,
  mixChromeHex,
  normalizeChromeColor,
  normalizeChromeHex,
  SECTION_HEADER_SWATCHES,
} from './chrome-color.util';

describe('normalizeChromeHex', () => {
  it('accepts #rrggbb and lowercases', () => {
    expect(normalizeChromeHex('#1E222D')).toBe('#1e222d');
  });

  it('accepts rrggbb without hash', () => {
    expect(normalizeChromeHex('f2f2f2')).toBe('#f2f2f2');
    expect(normalizeChromeHex('F2F2F2')).toBe('#f2f2f2');
  });

  it('rejects invalid values', () => {
    expect(normalizeChromeHex('#fff')).toBeUndefined();
    expect(normalizeChromeHex('red')).toBeUndefined();
    expect(normalizeChromeHex(null)).toBeUndefined();
  });
});

describe('normalizeChromeColor', () => {
  it('keeps valid per-theme hexes', () => {
    expect(normalizeChromeColor({ dark: '#1E222D', light: 'F2F2F2' })).toEqual({
      dark: '#1e222d',
      light: '#f2f2f2',
    });
  });

  it('drops invalid entries and empty objects', () => {
    expect(normalizeChromeColor({ dark: 'nope' })).toBeUndefined();
    expect(normalizeChromeColor({})).toBeUndefined();
    expect(normalizeChromeColor(null)).toBeUndefined();
  });
});

describe('chromeContrastText', () => {
  it('returns white on near-black chrome', () => {
    expect(chromeContrastText('#1e222d')).toBe('#ffffff');
  });

  it('returns black on light pastel chrome', () => {
    expect(chromeContrastText('#ffe0b2')).toBe('#000000');
    expect(chromeContrastText('#c5cae9')).toBe('#000000');
  });
});

describe('mixChromeHex', () => {
  it('mixes toward black', () => {
    expect(mixChromeHex('#ffffff', 50, '#000000')).toBe('#808080');
  });
});

describe('chromeSurfaceDeclines', () => {
  it('lightens near-black chrome (default dark header)', () => {
    const declines = chromeSurfaceDeclines('dark', '#1e222d');
    expect(declines.elevated).toContain('#1e222d');
    expect(declines.elevated).toContain('#fff');
    expect(declines.hover).toContain('88%');
  });

  it('strongly darkens pastel purple in dark theme', () => {
    const declines = chromeSurfaceDeclines('dark', '#c5cae9');
    expect(declines.elevated).toBe('color-mix(in srgb, #c5cae9 84%, #000)');
    expect(declines.hover).toBe('color-mix(in srgb, #c5cae9 68%, #000)');
  });

  it('darkens mid purple chrome in dark theme', () => {
    const declines = chromeSurfaceDeclines('dark', '#5c6bc0');
    expect(declines.elevated).toBe('color-mix(in srgb, #5c6bc0 88%, #000)');
    expect(declines.hover).toBe('color-mix(in srgb, #5c6bc0 78%, #000)');
  });

  it('gently darkens light orange in light theme', () => {
    const declines = chromeSurfaceDeclines('light', '#ffe0b2');
    expect(declines.elevated).toBe('color-mix(in srgb, #ffe0b2 96%, #000)');
    expect(declines.hover).toBe('color-mix(in srgb, #ffe0b2 92%, #000)');
  });

  it('mixes toward black for light grey in light theme', () => {
    const declines = chromeSurfaceDeclines('light', '#f2f2f2');
    expect(declines.elevated).toContain('#000');
    expect(declines.hover).toContain('92%');
  });
});

describe('SECTION_HEADER_SWATCHES', () => {
  it('includes theme default section-header greys in greyscale order', () => {
    expect(SECTION_HEADER_SWATCHES[0]).toBe('#000000');
    expect(SECTION_HEADER_SWATCHES).toContain('#1e222d');
    expect(SECTION_HEADER_SWATCHES).toContain('#f2f2f2');
    expect(SECTION_HEADER_SWATCHES[SECTION_HEADER_SWATCHES.length - 1]).toBe(
      '#ad1457',
    );
    expect(SECTION_HEADER_SWATCHES.indexOf('#000000')).toBeLessThan(
      SECTION_HEADER_SWATCHES.indexOf('#ffffff'),
    );
  });
});

describe('applyChromeSurfaceVars', () => {
  it('sets section-header fill and contrast text vars', () => {
    const el = document.createElement('div');
    el.style.setProperty('--app-surface', '#ff0000');
    applyChromeSurfaceVars(el, 'light', '#ffe0b2');
    expect(el.style.getPropertyValue('--app-section-header')).toBe('#ffe0b2');
    expect(el.style.getPropertyValue('--app-section-header-text')).toBe(
      '#000000',
    );
    expect(
      el.style.getPropertyValue('--app-section-header-elevated-text'),
    ).toBe('#000000');
    expect(el.style.getPropertyValue('--app-surface')).toBe('#ff0000');

    applyChromeSurfaceVars(el, 'dark', '#1e222d');
    expect(el.style.getPropertyValue('--app-section-header-text')).toBe(
      '#ffffff',
    );

    applyChromeSurfaceVars(el, 'dark', undefined);
    expect(el.style.getPropertyValue('--app-section-header')).toBe('');
    expect(el.style.getPropertyValue('--app-section-header-text')).toBe('');
    expect(el.style.getPropertyValue('--app-section-header-elevated')).toBe('');
    expect(el.style.getPropertyValue('--app-section-header-hover')).toBe('');
  });
});
