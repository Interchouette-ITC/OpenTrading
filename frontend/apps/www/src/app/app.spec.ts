// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { OPEN_TRADING_WASM_TOKEN } from './core/wasm/wasm.factory';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        {
          provide: OPEN_TRADING_WASM_TOKEN,
          useValue: { hello: () => 'Greetings in return!' },
        },
      ],
    }).compileComponents();
  });

  it('should create the app', async () => {
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });
});
