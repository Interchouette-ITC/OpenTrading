// Copyright (c) 2026 Interchouette-ITC
// SPDX-License-Identifier: BUSL-1.1

/** Pointer movement (px) before a header press becomes a drag, not a click. */
export const SECTION_HEADER_DRAG_THRESHOLD_PX = 4;

/**
 * Arms click-vs-drag on a section header. Drag emits once past the threshold
 * using the original mousedown (so resize deltas stay correct). Click runs on
 * mouseup only when the pointer never crossed the threshold.
 */
export function armSectionHeaderGesture(options: {
  startEvent: MouseEvent;
  onDragStart: (startEvent: MouseEvent) => void;
  onClick: () => void;
}): void {
  const { startEvent, onDragStart, onClick } = options;
  if (startEvent.button !== 0) {
    return;
  }
  const startY = startEvent.clientY;
  let dragging = false;

  const onMove = (event: MouseEvent) => {
    if (dragging) {
      return;
    }
    if (Math.abs(event.clientY - startY) >= SECTION_HEADER_DRAG_THRESHOLD_PX) {
      dragging = true;
      onDragStart(startEvent);
    }
  };

  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    if (!dragging) {
      onClick();
    }
  };

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}
