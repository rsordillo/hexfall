import type { KeyboardEvent, PointerEvent } from 'react';

/** Immediate tap registration for phone games: pointer-down, no 300ms click delay. */
export function tapPressHandlers(onTap: () => void) {
  return {
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      onTap();
    },
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        onTap();
      }
    },
  };
}
