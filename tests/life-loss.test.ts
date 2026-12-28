import { describe, expect, it } from 'vitest';
import {
  LIFE_LOSS_OVERLAY_MS,
  LIFE_LOSS_REDUCED_MS,
  detectLifeLoss,
  dismissLifeLossOverlay,
  isLifeLossOverlayVisible,
  lifeLossBaselineAction,
  lifeLossCallout,
  lifeLossDurationMs,
  startLifeLossOverlay,
  type LifeSnapshot,
} from '../web/src/player/lifeLoss.ts';

function snap(overrides: Partial<LifeSnapshot> = {}): LifeSnapshot {
  return {
    lives: 3,
    phase: 'MINIGAMES_AND_BOXES',
    playerId: 'p1',
    roomCode: 'ABCD',
    ...overrides,
  };
}

describe('detectLifeLoss', () => {
  it('detects a live 1-life drop during an active game', () => {
    expect(detectLifeLoss(snap({ lives: 3 }), snap({ lives: 2 }))).toEqual({
      previousLives: 3,
      remainingLives: 2,
      lost: 1,
      eliminated: false,
    });
  });

  it('detects losing multiple lives at once', () => {
    expect(detectLifeLoss(snap({ lives: 4, phase: 'NEXT_ROUND_READY' }), snap({ lives: 2, phase: 'NEXT_ROUND_READY' }))).toEqual({
      previousLives: 4,
      remainingLives: 2,
      lost: 2,
      eliminated: false,
    });
  });

  it('detects a drop to 0 lives as elimination', () => {
    expect(detectLifeLoss(snap({ lives: 1, phase: 'ROUND_SUMMARY_AND_COLLAPSE' }), snap({ lives: 0, phase: 'ROUND_SUMMARY_AND_COLLAPSE' }))).toEqual({
      previousLives: 1,
      remainingLives: 0,
      lost: 1,
      eliminated: true,
    });
  });

  it('ignores the initial page load and first seated sync', () => {
    expect(detectLifeLoss(null, snap({ lives: 3 }))).toBeNull();
  });

  it('ignores reconnect or refresh when there is no previous in-memory snapshot', () => {
    expect(detectLifeLoss(null, snap({ lives: 1, phase: 'MOVEMENT' }))).toBeNull();
  });

  it('ignores a reconnect sync that reports lives lost while the phone was offline', () => {
    const primedAfterReconnect = null;
    expect(detectLifeLoss(primedAfterReconnect, snap({ lives: 1, phase: 'ROUND_SUMMARY_AND_COLLAPSE' }))).toBeNull();
    expect(detectLifeLoss(snap({ lives: 1 }), snap({ lives: 0 }))).toEqual({
      previousLives: 1,
      remainingLives: 0,
      lost: 1,
      eliminated: true,
    });
  });
});

describe('lifeLossBaselineAction', () => {
  it('waits for a fresh sync after reconnect instead of priming from stale lives', () => {
    expect(lifeLossBaselineAction({
      connected: false,
      hasSnapshotData: true,
      primed: true,
      syncSeq: 4,
      staleSeq: null,
    })).toBe('reset');
    expect(lifeLossBaselineAction({
      connected: true,
      hasSnapshotData: true,
      primed: false,
      syncSeq: 4,
      staleSeq: 4,
    })).toBe('wait');
    expect(lifeLossBaselineAction({
      connected: true,
      hasSnapshotData: true,
      primed: false,
      syncSeq: 5,
      staleSeq: 4,
    })).toBe('prime');
    expect(lifeLossBaselineAction({
      connected: true,
      hasSnapshotData: true,
      primed: true,
      syncSeq: 6,
      staleSeq: null,
    })).toBe('detect');
  });
});

describe('detectLifeLoss ignored cases', () => {
  it('ignores joining a room when the player or room identity changes', () => {
    expect(detectLifeLoss(snap({ playerId: 'p1', lives: 3 }), snap({ playerId: 'p2', lives: 2 }))).toBeNull();
    expect(detectLifeLoss(snap({ roomCode: 'ABCD', lives: 3 }), snap({ roomCode: 'WXYZ', lives: 2 }))).toBeNull();
  });

  it('ignores a Medkit or Extra Life gain', () => {
    expect(detectLifeLoss(snap({ lives: 2 }), snap({ lives: 3 }))).toBeNull();
  });

  it('ignores an unchanged lives count', () => {
    expect(detectLifeLoss(snap({ lives: 3 }), snap({ lives: 3 }))).toBeNull();
  });

  it('ignores resetting back to Lobby even when bonus lives drop to the start count', () => {
    expect(detectLifeLoss(snap({ lives: 5, phase: 'GAME_OVER' }), snap({ lives: 3, phase: 'LOBBY' }))).toBeNull();
    expect(detectLifeLoss(snap({ lives: 3, phase: 'LOBBY' }), snap({ lives: 3, phase: 'ROLE_REVEAL' }))).toBeNull();
  });
});

describe('lifeLossCallout', () => {
  it('uses punchy singular, plural, and eliminated copy', () => {
    expect(lifeLossCallout(1, 2)).toEqual({ headline: '-1 LIFE', detail: '2 LIVES LEFT' });
    expect(lifeLossCallout(2, 1)).toEqual({ headline: '-2 LIVES', detail: '1 LIFE LEFT' });
    expect(lifeLossCallout(1, 0)).toEqual({ headline: 'OUT!', detail: '0 LIVES LEFT' });
  });
});

describe('life-loss overlay dismiss', () => {
  it('auto-dismisses after the punchy overlay duration', () => {
    expect(LIFE_LOSS_OVERLAY_MS).toBeGreaterThanOrEqual(1600);
    expect(LIFE_LOSS_OVERLAY_MS).toBeLessThanOrEqual(2000);
    expect(lifeLossDurationMs(false)).toBe(LIFE_LOSS_OVERLAY_MS);
    expect(lifeLossDurationMs(true)).toBe(LIFE_LOSS_REDUCED_MS);

    const event = detectLifeLoss(snap({ lives: 3 }), snap({ lives: 2 }))!;
    const overlay = startLifeLossOverlay(event, 1_000, false);
    expect(isLifeLossOverlayVisible(overlay, 1_000)).toBe(true);
    expect(isLifeLossOverlayVisible(overlay, 1_000 + LIFE_LOSS_OVERLAY_MS - 1)).toBe(true);
    expect(isLifeLossOverlayVisible(overlay, 1_000 + LIFE_LOSS_OVERLAY_MS)).toBe(false);
  });

  it('clears immediately when the player taps to dismiss', () => {
    const event = detectLifeLoss(snap({ lives: 2 }), snap({ lives: 0 }))!;
    const overlay = startLifeLossOverlay(event, 5_000, false);
    expect(isLifeLossOverlayVisible(overlay, 5_200)).toBe(true);
    const dismissed = dismissLifeLossOverlay(overlay);
    expect(dismissed.dismissed).toBe(true);
    expect(isLifeLossOverlayVisible(dismissed, 5_200)).toBe(false);
  });

  it('uses a shorter still-readable overlay when motion is reduced', () => {
    const event = detectLifeLoss(snap({ lives: 3 }), snap({ lives: 1 }))!;
    const overlay = startLifeLossOverlay(event, 0, true);
    expect(overlay.durationMs).toBe(LIFE_LOSS_REDUCED_MS);
    expect(isLifeLossOverlayVisible(overlay, LIFE_LOSS_REDUCED_MS - 1)).toBe(true);
    expect(isLifeLossOverlayVisible(overlay, LIFE_LOSS_REDUCED_MS)).toBe(false);
  });
});
