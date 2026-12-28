export const LIFE_LOSS_OVERLAY_MS = 1800;
export const LIFE_LOSS_REDUCED_MS = 1100;

export type LifeSnapshot = {
  lives: number;
  phase: string;
  playerId: string;
  roomCode: string;
};

export type LifeLossEvent = {
  previousLives: number;
  remainingLives: number;
  lost: number;
  eliminated: boolean;
};

export type LifeLossOverlayState = {
  event: LifeLossEvent;
  startedAt: number;
  durationMs: number;
  dismissed: boolean;
};

export function lifeLossDurationMs(reducedMotion: boolean): number {
  return reducedMotion ? LIFE_LOSS_REDUCED_MS : LIFE_LOSS_OVERLAY_MS;
}

export type LifeLossBaselineAction = 'reset' | 'wait' | 'prime' | 'detect';

export function lifeLossBaselineAction(input: {
  connected: boolean;
  hasSnapshotData: boolean;
  primed: boolean;
  syncSeq: number;
  staleSeq: number | null;
}): LifeLossBaselineAction {
  if (!input.connected || !input.hasSnapshotData) return 'reset';
  if (!input.primed) {
    if (input.staleSeq != null && input.syncSeq <= input.staleSeq) return 'wait';
    return 'prime';
  }
  return 'detect';
}

export function detectLifeLoss(previous: LifeSnapshot | null, next: LifeSnapshot): LifeLossEvent | null {
  if (!previous) return null;
  if (previous.playerId !== next.playerId || previous.roomCode !== next.roomCode) return null;
  if (previous.phase === 'LOBBY' || next.phase === 'LOBBY') return null;
  if (next.lives >= previous.lives) return null;
  const lost = previous.lives - next.lives;
  if (lost <= 0) return null;
  return {
    previousLives: previous.lives,
    remainingLives: next.lives,
    lost,
    eliminated: next.lives <= 0,
  };
}

export function lifeLossCallout(lost: number, remaining: number): { headline: string; detail: string } {
  if (remaining <= 0) {
    return { headline: 'OUT!', detail: '0 LIVES LEFT' };
  }
  const headline = lost === 1 ? '-1 LIFE' : `-${lost} LIVES`;
  const detail = remaining === 1 ? '1 LIFE LEFT' : `${remaining} LIVES LEFT`;
  return { headline, detail };
}

export function startLifeLossOverlay(
  event: LifeLossEvent,
  now: number,
  reducedMotion: boolean,
): LifeLossOverlayState {
  return {
    event,
    startedAt: now,
    durationMs: lifeLossDurationMs(reducedMotion),
    dismissed: false,
  };
}

export function dismissLifeLossOverlay(state: LifeLossOverlayState): LifeLossOverlayState {
  return { ...state, dismissed: true };
}

export function isLifeLossOverlayVisible(state: LifeLossOverlayState | null, now: number): boolean {
  if (!state || state.dismissed) return false;
  return now - state.startedAt < state.durationMs;
}
