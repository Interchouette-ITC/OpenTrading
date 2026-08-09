// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import {
  DISPLAY_SETTINGS_KEY,
  clearThemeStorage,
  seedDisplaySettings,
} from '../../support/theme';

const MENU_BTN = 'button.topbar-brand__btn[aria-label="OpenTrading menu"]';
const MENU_PANEL = '.topbar-brand__menu[role="menu"]';
const THEME_TAB = '#app-settings-tab-theme';
const THEME_PANEL = '#app-settings-panel-theme';
const LIGHT_COLOR = '#app-settings-section-light';
const LIGHT_HEX = '#app-settings-section-light-hex';
const DARK_COLOR = '#app-settings-section-dark';
const DARK_HEX = '#app-settings-section-dark-hex';
const LIGHT_START = '#app-settings-light-start';
const DARK_START = '#app-settings-dark-start';
const SWATCH_BLUE = '#2962ff';
const HEX_RED = '#c62828';

describe('shell / shell-5005 settings Theme tab', () => {
  it('opens Theme tab from the OpenTrading menu', () => {
    visitSettingsTheme({ themeMode: 'light' });
    openSettingsTheme();

    cy.get(THEME_TAB).should('be.visible').and('have.class', 'active');
    cy.get(THEME_PANEL).should('be.visible');
    cy.get(THEME_PANEL).contains('Appearance').should('be.visible');
    cy.get(`${THEME_PANEL} input[name="theme-mode"][value="dark"]`).should(
      'be.visible',
    );
    cy.get(`${THEME_PANEL} input[name="theme-mode"][value="light"]`).should(
      'be.visible',
    );
    cy.get(`${THEME_PANEL} input[name="theme-mode"][value="auto"]`).should(
      'be.visible',
    );
    cy.get(THEME_PANEL).contains('Section headers').should('be.visible');
    cy.get(DARK_COLOR).should('be.visible');
    cy.get(LIGHT_HEX).should('be.visible');
    colorFieldReset(LIGHT_COLOR).should('be.disabled');
    colorFieldReset(DARK_COLOR).should('be.disabled');
  });

  it('switches Appearance to Light and Dark and persists themeMode', () => {
    visitSettingsTheme({ themeMode: 'auto' });
    openSettingsTheme();

    cy.get(`${THEME_PANEL} input[name="theme-mode"][value="light"]`)
      .should('be.visible')
      .check({ force: true });
    assertDocumentTheme('light');
    assertPersistedThemeMode('light');

    cy.get(`${THEME_PANEL} input[name="theme-mode"][value="dark"]`)
      .should('be.visible')
      .check({ force: true });
    assertDocumentTheme('dark');
    assertPersistedThemeMode('dark');
  });

  it('shows auto schedule inputs only when Auto is selected', () => {
    visitSettingsTheme({ themeMode: 'light' });
    openSettingsTheme();

    cy.get(LIGHT_START).should('not.exist');
    cy.get(DARK_START).should('not.exist');

    cy.get(`${THEME_PANEL} input[name="theme-mode"][value="auto"]`)
      .should('be.visible')
      .check({ force: true });
    cy.get(LIGHT_START).should('be.visible');
    cy.get(DARK_START).should('be.visible');

    cy.get(`${THEME_PANEL} input[name="theme-mode"][value="light"]`)
      .should('be.visible')
      .check({ force: true });
    cy.get(LIGHT_START).should('not.exist');
    cy.get(DARK_START).should('not.exist');
  });

  it('sets light section-header chrome from a palette swatch', () => {
    visitSettingsTheme({ themeMode: 'light' });
    openSettingsTheme();

    colorFieldPaletteToggle(LIGHT_COLOR).should('be.visible').click();
    cy.get(
      `#app-settings-section-light-swatches [data-swatch="${SWATCH_BLUE}"]`,
    )
      .should('be.visible')
      .click();

    assertSectionHeader(SWATCH_BLUE);
    assertPersistedChromeColor({ light: SWATCH_BLUE });
    colorFieldReset(LIGHT_COLOR).should('not.be.disabled');
  });

  it('sets light section-header chrome from the hex input', () => {
    visitSettingsTheme({ themeMode: 'light' });
    openSettingsTheme();

    cy.get(LIGHT_HEX).should('be.visible').clear().type(HEX_RED);
    assertSectionHeader(HEX_RED);
    assertPersistedChromeColor({ light: HEX_RED });
    colorFieldReset(LIGHT_COLOR).should('not.be.disabled');
  });

  it('resets light section-header chrome and clears the override', () => {
    visitSettingsTheme({
      themeMode: 'light',
      chromeColor: { light: SWATCH_BLUE },
    });
    openSettingsTheme();

    assertSectionHeader(SWATCH_BLUE);
    colorFieldReset(LIGHT_COLOR).should('not.be.disabled').click();
    assertSectionHeader('');
    cy.window().should((win) => {
      const raw = win.localStorage.getItem(DISPLAY_SETTINGS_KEY);
      expect(raw).to.be.a('string');
      const settings = JSON.parse(raw as string) as {
        chromeColor?: { light?: string; dark?: string };
      };
      expect(settings.chromeColor).to.eq(undefined);
    });
    colorFieldReset(LIGHT_COLOR).should('be.disabled');
  });

  it('applies per-theme chrome overrides for the active theme', () => {
    visitSettingsTheme({
      themeMode: 'light',
      chromeColor: { dark: '#112233', light: '#abcdef' },
    });
    openSettingsTheme();

    assertDocumentTheme('light');
    assertSectionHeader('#abcdef');

    cy.get(`${THEME_PANEL} input[name="theme-mode"][value="dark"]`)
      .should('be.visible')
      .check({ force: true });
    assertDocumentTheme('dark');
    assertSectionHeader('#112233');
  });

  it('opens only one section-header palette at a time', () => {
    visitSettingsTheme({ themeMode: 'light' });
    openSettingsTheme();

    colorFieldPaletteToggle(DARK_COLOR).should('be.visible').click();
    colorFieldPaletteToggle(DARK_COLOR).should(
      'have.attr',
      'aria-expanded',
      'true',
    );
    cy.get('#app-settings-section-dark-swatches').should(
      'have.class',
      'shcf__palette--open',
    );

    colorFieldPaletteToggle(LIGHT_COLOR).should('be.visible').click();
    colorFieldPaletteToggle(LIGHT_COLOR).should(
      'have.attr',
      'aria-expanded',
      'true',
    );
    colorFieldPaletteToggle(DARK_COLOR).should(
      'have.attr',
      'aria-expanded',
      'false',
    );
    cy.get('#app-settings-section-dark-swatches').should(
      'not.have.class',
      'shcf__palette--open',
    );
  });
});

function visitSettingsTheme(
  settings: Parameters<typeof seedDisplaySettings>[1],
): void {
  cy.visit('/', {
    onBeforeLoad(win) {
      clearThemeStorage(win);
      seedDisplaySettings(win, settings);
    },
  });
  cy.closeDisclaimer();
}

function openSettingsTheme(): void {
  cy.get(MENU_BTN).should('be.visible').click();
  cy.get(MENU_PANEL).should('be.visible');
  cy.contains(`${MENU_PANEL} [role="menuitem"]`, 'Settings')
    .should('be.visible')
    .click();
  cy.get(THEME_PANEL).should('be.visible');
}

function colorFieldRoot(colorInputSel: string): Cypress.Chainable<JQuery> {
  return cy.get(colorInputSel).closest('.shcf');
}

function colorFieldReset(
  colorInputSel: string,
): Cypress.Chainable<JQuery<HTMLElement>> {
  return colorFieldRoot(colorInputSel).find('.shcf__reset');
}

function colorFieldPaletteToggle(
  colorInputSel: string,
): Cypress.Chainable<JQuery<HTMLElement>> {
  return colorFieldRoot(colorInputSel).find('.shcf__palette-toggle');
}

function assertDocumentTheme(theme: 'light' | 'dark'): void {
  cy.document().should((doc) => {
    expect(doc.documentElement.getAttribute('data-theme')).to.eq(theme);
    expect(doc.documentElement.style.colorScheme).to.eq(theme);
  });
}

function assertSectionHeader(hex: string): void {
  cy.document().should((doc) => {
    expect(
      doc.documentElement.style.getPropertyValue('--app-section-header'),
    ).to.eq(hex);
  });
}

function assertPersistedThemeMode(themeMode: 'dark' | 'light' | 'auto'): void {
  cy.window().should((win) => {
    const raw = win.localStorage.getItem(DISPLAY_SETTINGS_KEY);
    expect(raw).to.be.a('string');
    const settings = JSON.parse(raw as string) as { themeMode: string };
    expect(settings.themeMode).to.eq(themeMode);
  });
}

function assertPersistedChromeColor(chromeColor: {
  dark?: string;
  light?: string;
}): void {
  cy.window().should((win) => {
    const raw = win.localStorage.getItem(DISPLAY_SETTINGS_KEY);
    expect(raw).to.be.a('string');
    const settings = JSON.parse(raw as string) as {
      chromeColor?: { dark?: string; light?: string };
    };
    expect(settings.chromeColor).to.deep.eq(chromeColor);
  });
}
