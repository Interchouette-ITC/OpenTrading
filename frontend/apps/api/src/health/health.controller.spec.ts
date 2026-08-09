// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../app-version', () => ({
  APP_VERSION: '1.0.0',
}));

import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('GET /health returns healthy status, service name, and version', async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [HealthController],
    }).compile();
    const controller = moduleRef.get(HealthController);

    expect(controller.health()).toEqual({
      status: 'healthy',
      service: 'OpenTrading API',
      version: '1.0.0',
    });
  });
});
