// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import packageJson from '../../../../../package.json';

/** App semver synced from backend/Cargo.toml via scripts/version-sync.sh. */
export const APP_VERSION = packageJson.version;
