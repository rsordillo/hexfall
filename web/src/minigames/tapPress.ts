import type { KeyboardEvent, PointerEvent } from 'react';

type TapTarget = HTMLElement;

/** Immediate tap registration for phone games: pointer-down, no 300ms click delay. */
export function tapPressHandlers(onTap: () => void) {
  return {
    onPointerDown: (event: PointerEvent<TapTarget>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // Some browsers reject capture on disabled or detached nodes.
      }
      onTap();
    },
    onKeyDown: (event: KeyboardEvent<TapTarget>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onTap();
      }
    },
  };
}
