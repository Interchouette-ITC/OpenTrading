// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LegalDisclaimerComponent } from './legal-disclaimer.component';
import { LegalAcceptanceService } from '../../core/shell/legal-acceptance.service';
import { LocalStorageService } from '../../core/shell/local-storage.service';
import { LEGAL_VERSION } from '../../core/constants/legal.constants';
import { environment } from '../../../environments/environment';

describe('LegalDisclaimerComponent', () => {
  const originalHostedDemo = environment.hostedDemo;
  const storage = { get: vi.fn(), set: vi.fn() };
  const riskText = '# Risk Disclaimer\nTrading involves a risk of loss.';
  const privacyText = '# Privacy Notice\nHow application data is handled.';

  beforeEach(async () => {
    storage.get.mockReturnValue(null);
    storage.set.mockReset();
    environment.hostedDemo = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => ({
        ok: true,
        text: async () =>
          url.endsWith('RISK_DISCLAIMER.md') ? riskText : privacyText,
      })),
    );
    await TestBed.configureTestingModule({
      imports: [LegalDisclaimerComponent],
      providers: [{ provide: LocalStorageService, useValue: storage }],
    }).compileComponents();
  });

  afterEach(() => {
    environment.hostedDemo = originalHostedDemo;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function openNotice(): Promise<HTMLElement> {
    const fixture = TestBed.createComponent(LegalDisclaimerComponent);
    fixture.detectChanges();
    TestBed.inject(LegalAcceptanceService).openReadOnly();
    fixture.detectChanges();
    await fixture.whenStable();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).not.toContain(
        'Loading legal documents',
      );
    });
    return fixture.nativeElement;
  }

  function expectDocuments(host: HTMLElement): void {
    const documents = host.querySelectorAll('.legal-disclaimer__text');
    expect(documents).toHaveLength(2);
    expect(documents[0].textContent).toBe(riskText);
    expect(documents[1].textContent).toBe(privacyText);
    expect(host.querySelector('input[type="checkbox"]')).toBeNull();
    expect(host.textContent).not.toContain('I understand and accept');
  }

  it('opens both documents from the menu without requiring a legal gate', async () => {
    const host = await openNotice();
    expectDocuments(host);
    expect(TestBed.inject(LegalAcceptanceService).shouldShowGate()).toBe(false);
    expect(storage.set).not.toHaveBeenCalled();

    host.querySelector<HTMLButtonElement>('.legal-disclaimer__btn')?.click();
    TestBed.tick();
    expect(host.querySelector('[role="dialog"]')).toBeNull();
  });

  it.each(['desktop', 'hosted'] as const)(
    'keeps both documents readable after acceptance in %s mode',
    async (context) => {
      if (context === 'desktop') {
        vi.stubGlobal('__TAURI_INTERNALS__', {});
      }
      environment.hostedDemo = context === 'hosted';
      storage.get.mockReturnValue({
        version: LEGAL_VERSION,
        acceptedAt: '2026-07-09T12:00:00.000Z',
        context,
      });

      expectDocuments(await openNotice());
      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining(
          context === 'desktop' ? 'PRIVACY_DESKTOP.md' : 'PRIVACY_HOSTED.md',
        ),
      );
      expect(storage.set).not.toHaveBeenCalled();
    },
  );

  it('does not bypass required acceptance when closing the menu notice', async () => {
    environment.hostedDemo = true;
    const host = await openNotice();
    expectDocuments(host);
    host.querySelector<HTMLButtonElement>('.legal-disclaimer__btn')?.click();
    TestBed.tick();

    const legal = TestBed.inject(LegalAcceptanceService);
    expect(legal.shouldShowGate()).toBe(true);
    expect(legal.isOpen()).toBe(true);
    expect(host.querySelector('input[type="checkbox"]')).not.toBeNull();
    expect(
      host.querySelector<HTMLButtonElement>('.legal-disclaimer__btn--primary')
        ?.disabled,
    ).toBe(true);
    expect(storage.set).not.toHaveBeenCalled();
  });
});
