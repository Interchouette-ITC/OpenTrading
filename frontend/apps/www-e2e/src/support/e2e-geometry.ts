// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Viewport sizes for Cypress specs.
 * Keep in sync with `apps/www-e2e/e2e-geometry.json` (Node/Playwright/config).
 */
/** Dual-monitor landscape (physical ~1920×1080; chrome ≈1920×966). */
export const VIEWPORT_HORIZONTAL = { width: 1920, height: 966 } as const;

/** Dual-monitor portrait (physical ~1080×1920; chrome ≈1080×1796). */
export const VIEWPORT_VERTICAL = { width: 1080, height: 1796 } as const;
