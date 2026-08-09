// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  DISPLAY_SETTINGS_KEY,
  DEFAULT_DARK_START,
  DEFAULT_LIGHT_START,
  clearThemeStorage,
  seedDisplaySettings,
  stubLocalDate,
} from '../../support/theme';

describe('shell / shell-5006 default theme auto', () => {
  it('persists auto mode with 08:00–20:00 schedule on first load', () => {
    visitTheme({ clear: true, hours: 12, minutes: 0 });

    cy.window().should((win) => {
      const raw = win.localStorage.getItem(DISPLAY_SETTINGS_KEY);
      expect(raw, 'display settings persisted').to.be.a('string');
      const settings = JSON.parse(raw as string) as {
        themeMode: string;
        lightStart: string;
        darkStart: string;
      };
      expect(settings.themeMode).to.eq('auto');
      expect(settings.lightStart).to.eq(DEFAULT_LIGHT_START);
      expect(settings.darkStart).to.eq(DEFAULT_DARK_START);
    });

    assertDocumentTheme('light');
  });

  it('applies light at local noon with default auto schedule', () => {
    visitTheme({ clear: true, hours: 12, minutes: 0 });
    assertDocumentTheme('light');
  });

  it('applies dark at local 21:00 with default auto schedule', () => {
    visitTheme({ clear: true, hours: 21, minutes: 0 });
    assertDocumentTheme('dark');
  });

  it('applies light at 08:00 and dark at 20:00 boundaries', () => {
    visitTheme({ clear: true, hours: 8, minutes: 0 });
    assertDocumentTheme('light');

    visitTheme({ clear: true, hours: 20, minutes: 0 });
    assertDocumentTheme('dark');
  });

  it('keeps manual dark at noon (overrides schedule)', () => {
    visitTheme({
      hours: 12,
      minutes: 0,
      settings: { themeMode: 'dark' },
    });
    assertDocumentTheme('dark');
  });

  it('keeps manual light at night (overrides schedule)', () => {
    visitTheme({
      hours: 21,
      minutes: 0,
      settings: { themeMode: 'light' },
    });
    assertDocumentTheme('light');
  });

  it('top-bar toggle exits auto and persists manual mode across reload', () => {
    visitTheme({ clear: true, hours: 12, minutes: 0 });
    assertDocumentTheme('light');

    cy.get('button.layout__topbar-btn--theme').click();
    assertDocumentTheme('dark');

    cy.window().should((win) => {
      const raw = win.localStorage.getItem(DISPLAY_SETTINGS_KEY);
      expect(raw).to.be.a('string');
      const settings = JSON.parse(raw as string) as { themeMode: string };
      expect(settings.themeMode).to.eq('dark');
    });

    visitTheme({ hours: 12, minutes: 0 });
    assertDocumentTheme('dark');
    cy.window().should((win) => {
      const raw = win.localStorage.getItem(DISPLAY_SETTINGS_KEY);
      const settings = JSON.parse(raw as string) as { themeMode: string };
      expect(settings.themeMode).to.eq('dark');
    });
  });

  it('applies light theme when auto schedule light window covers now', () => {
    visitTheme({
      hours: 12,
      minutes: 0,
      settings: {
        themeMode: 'auto',
        lightStart: '00:00',
        darkStart: '23:59',
      },
    });
    assertDocumentTheme('light');
  });

  it('applies dark theme when auto schedule light window excludes now', () => {
    visitTheme({
      settings: {
        themeMode: 'auto',
        lightStart: '00:00',
        darkStart: '00:01',
      },
      hours: 12,
      minutes: 0,
    });
    assertDocumentTheme('dark');
  });
});

function assertDocumentTheme(theme: 'light' | 'dark'): void {
  cy.document().should((doc) => {
    expect(doc.documentElement.getAttribute('data-theme')).to.eq(theme);
    expect(doc.documentElement.style.colorScheme).to.eq(theme);
  });
}

function visitTheme(opts: {
  clear?: boolean;
  hours?: number;
  minutes?: number;
  settings?: Parameters<typeof seedDisplaySettings>[1];
}): void {
  cy.visit('/', {
    onBeforeLoad(win) {
      if (opts.clear || opts.settings) {
        clearThemeStorage(win);
      }
      if (opts.hours != null && opts.minutes != null) {
        stubLocalDate(win, opts.hours, opts.minutes);
      }
      if (opts.settings) {
        seedDisplaySettings(win, opts.settings);
      }
    },
  });
  cy.closeDisclaimer();
}
