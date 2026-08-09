// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import type {
  AppTheme,
  ChromeColorSettings,
} from '../constants/first-load.defaults';

const HEX_RRGGBB = /^#[0-9a-f]{6}$/;

const SECTION_HEADER_VAR = '--app-section-header';
const SECTION_ELEVATED_VAR = '--app-section-header-elevated';
const SECTION_HOVER_VAR = '--app-section-header-hover';
const SECTION_TEXT_VAR = '--app-section-header-text';
const SECTION_ELEVATED_TEXT_VAR = '--app-section-header-elevated-text';
const SECTION_HOVER_TEXT_VAR = '--app-section-header-hover-text';

const SECTION_CHROME_VARS = [
  SECTION_HEADER_VAR,
  SECTION_ELEVATED_VAR,
  SECTION_HOVER_VAR,
  SECTION_TEXT_VAR,
  SECTION_ELEVATED_TEXT_VAR,
  SECTION_HOVER_TEXT_VAR,
] as const;

/**
 * Preset swatches: greyscale black→white, then hue rainbow (pastel / mid / deep).
 * Includes theme defaults `#1e222d` and `#f2f2f2`.
 */
export const SECTION_HEADER_SWATCHES: readonly string[] = [
  // Greyscale (black → white)
  '#000000',
  '#1a1a1a',
  '#1e222d',
  '#2a2e39',
  '#4a5568',
  '#787b86',
  '#9e9e9e',
  '#b5b5b5',
  '#dedede',
  '#e8e8e8',
  '#f2f2f2',
  '#ffffff',
  // Pastel
  '#ffcdd2',
  '#ffe0b2',
  '#fff9c4',
  '#dcedc8',
  '#c8e6c9',
  '#b2dfdb',
  '#b3e5fc',
  '#bbdefb',
  '#c5cae9',
  '#d1c4e9',
  '#e1bee7',
  '#f8bbd0',
  // Mid
  '#ef5350',
  '#ff9800',
  '#ffeb3b',
  '#8bc34a',
  '#66bb6a',
  '#26a69a',
  '#29b6f6',
  '#2962ff',
  '#5c6bc0',
  '#7c4dff',
  '#ab47bc',
  '#ec407a',
  // Deep
  '#c62828',
  '#ef6c00',
  '#f9a825',
  '#558b2f',
  '#2e7d32',
  '#00897b',
  '#0277bd',
  '#1565c0',
  '#283593',
  '#4527a0',
  '#6a1b9a',
  '#ad1457',
];

/** Black or white for readable text on a chrome background. */
export type ChromeContrastText = '#000000' | '#ffffff';

/** Returns lowercase `#rrggbb` or undefined when the value is not a valid hex. */
export function normalizeChromeHex(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().toLowerCase();
  if (!trimmed) return undefined;
  const withHash = trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
  if (!HEX_RRGGBB.test(withHash)) return undefined;
  return withHash;
}

/** Normalizes optional per-theme section-header hexes; returns undefined when empty. */
export function normalizeChromeColor(
  raw: unknown,
): ChromeColorSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const dark = normalizeChromeHex(obj['dark']);
  const light = normalizeChromeHex(obj['light']);
  if (!dark && !light) return undefined;
  return {
    ...(dark ? { dark } : {}),
    ...(light ? { light } : {}),
  };
}

/** sRGB relative luminance of `#rrggbb` (0 = black, 1 = white). */
export function chromeRelativeLuminance(chromeHex: string): number {
  const r = Number.parseInt(chromeHex.slice(1, 3), 16) / 255;
  const g = Number.parseInt(chromeHex.slice(3, 5), 16) / 255;
  const b = Number.parseInt(chromeHex.slice(5, 7), 16) / 255;
  const toLinear = (c: number): number =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * Picks black or white text for `bgHex` (WCAG-ish luminance cutoff).
 * Does not affect green/red data colors — chrome labels only.
 */
export function chromeContrastText(bgHex: string): ChromeContrastText {
  return chromeRelativeLuminance(bgHex) > 0.179 ? '#000000' : '#ffffff';
}

/**
 * Mixes `chromeHex` toward black or white; `percentKept` is the chrome share
 * (same meaning as `color-mix(in srgb, hex N%, toward)`).
 */
export function mixChromeHex(
  chromeHex: string,
  percentKept: number,
  toward: '#000000' | '#ffffff',
): string {
  const p = percentKept / 100;
  const r = Number.parseInt(chromeHex.slice(1, 3), 16);
  const g = Number.parseInt(chromeHex.slice(3, 5), 16);
  const b = Number.parseInt(chromeHex.slice(5, 7), 16);
  const tr = toward === '#000000' ? 0 : 255;
  const mix = (channel: number): number =>
    Math.round(channel * p + tr * (1 - p));
  const toHex = (n: number): string =>
    Math.max(0, Math.min(255, n)).toString(16).padStart(2, '0');
  return `#${toHex(mix(r))}${toHex(mix(g))}${toHex(mix(b))}`;
}

/**
 * Dark-theme darken strength: pastels need more black; mid hues less.
 * Returns base mix percentages (higher = closer to chrome hex).
 */
export function darkThemeDarkenPercents(luminance: number): {
  elevatedPct: number;
  hoverPct: number;
} {
  if (luminance >= 0.45) {
    return { elevatedPct: 84, hoverPct: 68 };
  }
  if (luminance >= 0.15) {
    return { elevatedPct: 88, hoverPct: 78 };
  }
  return { elevatedPct: 94, hoverPct: 88 };
}

/** Builds elevated/hover `color-mix` values from a section-header base hex. */
export function chromeSurfaceDeclines(
  theme: AppTheme,
  chromeHex: string,
): { elevated: string; hover: string } {
  const ladder = chromeSurfaceLadder(theme, chromeHex);
  return { elevated: ladder.elevatedCss, hover: ladder.hoverCss };
}

/** Resolved chrome ladder: CSS mixes + hexes for contrast text. */
export function chromeSurfaceLadder(
  theme: AppTheme,
  chromeHex: string,
): {
  elevatedCss: string;
  hoverCss: string;
  elevatedHex: string;
  hoverHex: string;
} {
  const luminance = chromeRelativeLuminance(chromeHex);

  if (luminance < 0.04) {
    return {
      elevatedCss: `color-mix(in srgb, ${chromeHex} 94%, #fff)`,
      hoverCss: `color-mix(in srgb, ${chromeHex} 88%, #fff)`,
      elevatedHex: mixChromeHex(chromeHex, 94, '#ffffff'),
      hoverHex: mixChromeHex(chromeHex, 88, '#ffffff'),
    };
  }

  if (theme === 'light') {
    return {
      elevatedCss: `color-mix(in srgb, ${chromeHex} 96%, #000)`,
      hoverCss: `color-mix(in srgb, ${chromeHex} 92%, #000)`,
      elevatedHex: mixChromeHex(chromeHex, 96, '#000000'),
      hoverHex: mixChromeHex(chromeHex, 92, '#000000'),
    };
  }

  const { elevatedPct, hoverPct } = darkThemeDarkenPercents(luminance);
  return {
    elevatedCss: `color-mix(in srgb, ${chromeHex} ${elevatedPct}%, #000)`,
    hoverCss: `color-mix(in srgb, ${chromeHex} ${hoverPct}%, #000)`,
    elevatedHex: mixChromeHex(chromeHex, elevatedPct, '#000000'),
    hoverHex: mixChromeHex(chromeHex, hoverPct, '#000000'),
  };
}

function clearSectionChromeOverrides(el: HTMLElement): void {
  for (const name of SECTION_CHROME_VARS) {
    el.style.removeProperty(name);
  }
}

/** Sets or clears `--app-section-header*` fill + contrast text on an element. */
export function applyChromeSurfaceVars(
  el: HTMLElement,
  theme: AppTheme,
  chromeHex: string | undefined,
): void {
  if (!chromeHex) {
    clearSectionChromeOverrides(el);
    return;
  }
  const ladder = chromeSurfaceLadder(theme, chromeHex);
  el.style.setProperty(SECTION_HEADER_VAR, chromeHex);
  el.style.setProperty(SECTION_ELEVATED_VAR, ladder.elevatedCss);
  el.style.setProperty(SECTION_HOVER_VAR, ladder.hoverCss);
  el.style.setProperty(SECTION_TEXT_VAR, chromeContrastText(chromeHex));
  el.style.setProperty(
    SECTION_ELEVATED_TEXT_VAR,
    chromeContrastText(ladder.elevatedHex),
  );
  el.style.setProperty(
    SECTION_HOVER_TEXT_VAR,
    chromeContrastText(ladder.hoverHex),
  );
}
