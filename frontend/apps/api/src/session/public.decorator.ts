// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Skips SessionGuard (session bootstrap and health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
