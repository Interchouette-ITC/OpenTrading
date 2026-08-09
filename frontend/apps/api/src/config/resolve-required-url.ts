// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

/** Resolves an env URL: require in production, else default; strip trailing slash. */
export function resolveRequiredUrl(
  envKey: string,
  defaultUrl: string,
  logger: Logger,
  config: ConfigService,
): string {
  const envUrl = config.get<string>(envKey);
  const isProduction = process.env.NODE_ENV === 'production';

  let url: string;
  if (envUrl) {
    url = envUrl;
  } else if (isProduction) {
    logger.error(
      `${envKey} is required in production but is missing. Application cannot start.`,
    );
    throw new Error(`${envKey} is required in production environment`);
  } else {
    logger.warn(`${envKey} not set, using default: ${defaultUrl}`);
    url = defaultUrl;
  }

  return url.replace(/\/$/, '');
}
