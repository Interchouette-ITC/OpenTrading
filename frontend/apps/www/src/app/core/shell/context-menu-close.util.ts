// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/**
 * Attaches document listeners to close a context menu on outside click or Escape.
 * Returns a cleanup function that removes the listeners.
 */
export function attachContextMenuCloseListeners(
  getMenuElement: () => HTMLElement | undefined,
  close: () => void,
): () => void {
  const closeIfOutside = (e: MouseEvent): void => {
    const el = getMenuElement();
    if (el && e.target instanceof Node && !el.contains(e.target)) {
      close();
    }
  };
  const closeOnEscape = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('mousedown', closeIfOutside, true);
  document.addEventListener('keydown', closeOnEscape, true);
  return () => {
    document.removeEventListener('mousedown', closeIfOutside, true);
    document.removeEventListener('keydown', closeOnEscape, true);
  };
}
