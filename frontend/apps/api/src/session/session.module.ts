// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { SessionController } from './session.controller';
import { SessionGuard } from './session.guard';
import { SessionService } from './session.service';
import { UserContextService } from './user-context.service';

/** SessionModule — public API. */
@Global()
@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: SessionService.sessionSecret(),
      signOptions: { expiresIn: '30d' },
    }),
  ],
  controllers: [SessionController],
  providers: [SessionService, SessionGuard, UserContextService],
  exports: [SessionService, SessionGuard, UserContextService],
})
export class SessionModule {}
