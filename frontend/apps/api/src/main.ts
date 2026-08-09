// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { AppModule } from './app/app.module';
import {
  API_MAX_BODY_BYTES,
  API_MAX_BODY_LIMIT,
} from './constants/api-body-limit';
import { API_GLOBAL_PREFIX } from './constants/api-prefix';
import { SessionGuard } from './session/session.guard';
import { SessionService } from './session/session.service';
import { readFileSync } from 'fs';
import { join } from 'path';

// Read package.json from the workspace root
const packageJsonPath = join(process.cwd(), 'package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const globalPrefix = API_GLOBAL_PREFIX;
  app.setGlobalPrefix(globalPrefix);

  app.useBodyParser('json', { limit: API_MAX_BODY_LIMIT });
  app.useBodyParser('urlencoded', {
    limit: API_MAX_BODY_LIMIT,
    extended: true,
  });
  Logger.log(
    `Request body limit: ${API_MAX_BODY_LIMIT} (${API_MAX_BODY_BYTES} bytes)`,
  );

  app.enableCors({
    origin: true,
    credentials: true,
  });

  app.use(cookieParser(SessionService.sessionSecret()));

  const isDev = process.env.NODE_ENV !== 'production';

  // Setup Swagger documentation (development only) - must be before guards
  if (isDev) {
    const version = packageJson.version || '0.0.0';
    Logger.log(`Setting Swagger version to: ${version}`);
    const swaggerConfig = new DocumentBuilder()
      .setTitle('OpenTrading API')
      .setDescription('API documentation for OpenTrading application')
      .setVersion(version)
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    // Use the full path including global prefix since Swagger doesn't automatically use global prefix
    SwaggerModule.setup(`${globalPrefix}/docs`, app, document);

    Logger.log(`📚 Swagger documentation available at: /${globalPrefix}/docs`);
  }

  app.useGlobalGuards(app.get(SessionGuard));

  const port = process.env.PORT || 3000;
  await app.listen(port);
  Logger.log(
    `🚀 Application is running on: http://localhost:${port}/${globalPrefix}`,
  );
}

bootstrap();
