import { describe, expect, it } from 'vitest';
import { formatMs, reactionMsFromScore, roundMs } from '../shared/ms.ts';
import { hexTapBeatAt, hexTapLiveBeat, pendingQuickDrawScore, quickDrawEffectiveUnlockAt, reactionTapResult, reconcilePendingQuickDrawTaps, speedTapAccepts } from '../shared/tap.ts';
import { contestScore } from '../server/src/game/roundResults.ts';
import { DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';

function forceReactionDuel() {
  for (let seed = 1; seed <= 80; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'reaction');
    for (const player of room.players) room.submitEncounter(player.id, 'fight');
    if (room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(room.murdererId!); } catch { /* optional */ }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    }
    const game = room.miniGames.find((item) => item.kind === 'reaction');
    if (game) return { room, game };
  }
  throw new Error('Could not roll reaction');
}

describe('integer millisecond scores', () => {
  it('rounds and formats millisecond values with no decimal places', () => {
    expect(roundMs(758.3000000007451)).toBe(758);
    expect(formatMs(758.3000000007451)).toBe('758 ms');
    expect(formatMs(758.3000000007451)).not.toMatch(/\./);
    expect(reactionMsFromScore(10000 - 758.3000000007451)).toBe(758);
    expect(formatMs(reactionMsFromScore(10000 - 758.3000000007451))).toBe('758 ms');
  });

  it('stores and wash-up formats Reaction Duel times as whole milliseconds', () => {
    const { room, game } = forceReactionDuel();
    const [a, b] = room.players;
    room.submitMinigame(a!.id, { gameId: game.id, reactionMs: 758.3000000007451 }, game.playStartsAt + 800);
    room.submitMinigame(b!.id, { gameId: game.id, reactionMs: 901.62 }, game.playStartsAt + 950);
    expect(Number.isInteger(game.results[a!.id])).toBe(true);
    expect(game.results[a!.id]).toBe(10000 - 758);
    expect(contestScore(game, a!.id, false)).toBe('758 ms');
    expect(contestScore(game, b!.id, false)).toBe('902 ms');
    expect(contestScore(game, a!.id, false)).not.toMatch(/\d+\.\d+/);
  });
});

describe('tap handling', () => {
  it('records Reaction Duel false starts before GO and integer times after GO', () => {
    expect(reactionTapResult(null, 1200)).toEqual({ falseStart: true, reactionMs: 0 });
    expect(reactionTapResult(1000, 999.6)).toEqual({ falseStart: true, reactionMs: 0 });
    expect(reactionTapResult(1000, 1758.3000000007451)).toEqual({ falseStart: false, reactionMs: 758 });
  });

  it('hits Hex Tap gold and red decoys on pointer-time elapsed values', () => {
    const schedule = [
      { id: 1, hex: 2, kind: 'gold' as const, startMs: 200, endMs: 680 },
      { id: 2, hex: 4, kind: 'bomb' as const, startMs: 420, endMs: 840 },
    ];
    expect(hexTapBeatAt(schedule, 2, 200.4)?.kind).toBe('gold');
    expect(hexTapBeatAt(schedule, 4, 500.8)?.kind).toBe('bomb');
    expect(hexTapBeatAt(schedule, 2, 900)).toBeUndefined();
  });

  it('prefers a newly lit Hex Tap beat over an expired beat still inside the grace window', () => {
    const schedule = [
      { id: 1, hex: 2, kind: 'bomb' as const, startMs: 200, endMs: 400 },
      { id: 2, hex: 2, kind: 'gold' as const, startMs: 410, endMs: 700 },
    ];
    expect(hexTapBeatAt(schedule, 2, 420)?.id).toBe(2);
    expect(hexTapBeatAt(schedule, 2, 420)?.kind).toBe('gold');
    expect(hexTapBeatAt(schedule, 2, 405)?.id).toBe(1);
    expect(hexTapBeatAt(schedule, 2, 420, 0)?.id).toBe(2);
    expect(hexTapBeatAt(schedule, 2, 405, 0)).toBeUndefined();
  });

  it('lets a later overlapping Hex Tap beat win so a new lit hex still scores', () => {
    const schedule = [
      { id: 1, hex: 2, kind: 'gold' as const, startMs: 200, endMs: 640 },
      { id: 2, hex: 2, kind: 'bomb' as const, startMs: 500, endMs: 860 },
    ];
    expect(hexTapBeatAt(schedule, 2, 540)?.id).toBe(2);
    expect(hexTapLiveBeat(schedule, 2, 540, [1])?.id).toBe(2);
    expect(hexTapLiveBeat(schedule, 2, 540, [1])?.kind).toBe('bomb');
  });

  it('accepts Speed Tap Race presses until the live end time', () => {
    expect(speedTapAccepts(false, 7999.2, 8000)).toBe(true);
    expect(speedTapAccepts(false, 8000, 8000)).toBe(false);
    expect(speedTapAccepts(true, 100, 8000)).toBe(false);
  });

  it('keeps unacknowledged Quick Draw tap deltas when a server snapshot arrives', () => {
    expect(reconcilePendingQuickDrawTaps({ penalties: 2, scores: 0 }, { penaltyDelta: 1, tapDelta: -1 }))
      .toEqual({ penalties: 1, scores: 0 });
    expect(reconcilePendingQuickDrawTaps({ penalties: 1, scores: 2 }, { penaltyDelta: 1, tapDelta: -1 }))
      .toEqual({ penalties: 0, scores: 2 });
    expect(pendingQuickDrawScore(-1, { penalties: 0, scores: 2 })).toBe(1);
    expect(reconcilePendingQuickDrawTaps({ penalties: 0, scores: 3 }, { penaltyDelta: 0, tapDelta: 1 }))
      .toEqual({ penalties: 0, scores: 2 });
    expect(reconcilePendingQuickDrawTaps({ penalties: 1, scores: 1 }, { penaltyDelta: 1, tapDelta: 0 }))
      .toEqual({ penalties: 0, scores: 0 });
    expect(quickDrawEffectiveUnlockAt(1000, 1000, false)).toBe(1000);
    expect(quickDrawEffectiveUnlockAt(1000, 1000, true)).toBe(3000);
    expect(quickDrawEffectiveUnlockAt(1000, 1000, true, 4000)).toBe(5000);
    expect(quickDrawEffectiveUnlockAt(1000, 3000, true)).toBe(3000);
  });
});
