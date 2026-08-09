// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { validatePatternBaseBlob } from './pattern-capture-snapshot.util';

describe('validatePatternBaseBlob', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 690,
        height: 380,
        close: vi.fn(),
      }),
    );
  });

  it('accepts a large PNG blob with valid dimensions', async () => {
    const blob = new Blob([new Uint8Array(24_039).fill(1)], {
      type: 'image/png',
    });
    await expect(validatePatternBaseBlob(blob)).resolves.toBe(true);
  });

  it('rejects tiny blobs', async () => {
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' });
    await expect(validatePatternBaseBlob(blob)).resolves.toBe(false);
  });
});
