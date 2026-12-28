import { describe, expect, it } from 'vitest';
import { DUEL_MINI_GAME_KINDS, FFA_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { hexTapBeatAt, hexTapLiveBeat } from '../shared/tap.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';

function forceKind(kind: MiniGameKind, mode: 'ffa' | '1v1') {
  for (let seed = 40; seed < 220; seed++) {
    const count = mode === 'ffa' ? 3 : 2;
    const room = makeRoom(count, seed);
    readyAll(room);
    if (mode === 'ffa') {
      for (const player of room.players) room.placePlayer(player.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = FFA_MINI_GAME_KINDS.filter((item) => item !== kind);
      skipSolos(room);
    } else {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((item) => item !== kind);
      skipSolos(room);
      room.submitEncounter(room.players[0]!.id, 'fight');
      room.submitEncounter(room.players[1]!.id, 'fight');
    }
    if (room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(room.murdererId!); } catch { /* optional */ }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    }
    const game = room.miniGames.find((item) => item.kind === kind);
    if (game) return { room, game };
  }
  throw new Error(`Could not roll ${kind} ${mode}`);
}

describe('rapid tap logging', () => {
  it('prefers the newest overlapping Hex Tap beat and still scores a later open beat', () => {
    const schedule = [
      { id: 1, hex: 3, kind: 'gold' as const, startMs: 200, endMs: 640 },
      { id: 2, hex: 3, kind: 'gold' as const, startMs: 520, endMs: 900 },
    ];
    expect(hexTapBeatAt(schedule, 3, 560)?.id).toBe(2);
    expect(hexTapLiveBeat(schedule, 3, 560, [1])?.id).toBe(2);
    expect(hexTapLiveBeat(schedule, 3, 560, [1, 2])?.id).toBe(2);
    const mixed = [
      { id: 1, hex: 3, kind: 'gold' as const, startMs: 200, endMs: 640 },
      { id: 2, hex: 3, kind: 'bomb' as const, startMs: 520, endMs: 900 },
    ];
    expect(hexTapLiveBeat(mixed, 3, 560, [1])?.kind).toBe('bomb');
  });

  it('logs every rapid Hex Tap gold even when submits arrive 1ms apart', () => {
    const ffa = forceKind('hex_tap', 'ffa');
    const player = ffa.room.players[0]!;
    const golds = ffa.game.hexTap!.schedule.filter((beat) => beat.kind === 'gold');
    expect(golds.length).toBeGreaterThanOrEqual(20);
    golds.forEach((gold, index) => {
      ffa.room.submitMinigame(player.id, {
        gameId: ffa.game.id,
        hexTap: gold.hex,
        elapsedMs: gold.startMs + 12,
      }, ffa.game.playStartsAt + gold.startMs + 12 + index);
    });
    expect(ffa.game.hexTap!.scores[player.id]).toBe(golds.length);
    expect(ffa.game.hexTap!.tapped[player.id]).toHaveLength(golds.length);
  });

  it('scores a newly lit overlapping Hex Tap beat after the previous beat on that hex was already tapped', () => {
    const ffa = forceKind('hex_tap', 'ffa');
    const player = ffa.room.players[0]!;
    const schedule = ffa.game.hexTap!.schedule;
    const overlap = schedule.find((beat, index) => {
      const next = schedule.slice(index + 1).find((item) => item.hex === beat.hex && item.startMs <= beat.endMs);
      return Boolean(next);
    });
    if (!overlap) {
      const gold = schedule.find((beat) => beat.kind === 'gold')!;
      ffa.room.submitMinigame(player.id, {
        gameId: ffa.game.id,
        hexTap: gold.hex,
        elapsedMs: gold.startMs + 10,
      }, ffa.game.playStartsAt + gold.startMs + 10);
      expect(ffa.game.hexTap!.tapped[player.id]).toContain(gold.id);
      return;
    }
    const next = schedule.find((beat) => beat.hex === overlap.hex && beat.startMs > overlap.startMs && beat.startMs <= overlap.endMs)!;
    ffa.room.submitMinigame(player.id, {
      gameId: ffa.game.id,
      hexTap: overlap.hex,
      elapsedMs: overlap.startMs + 8,
    }, ffa.game.playStartsAt + overlap.startMs + 8);
    ffa.room.submitMinigame(player.id, {
      gameId: ffa.game.id,
      hexTap: next.hex,
      elapsedMs: next.startMs + 8,
    }, ffa.game.playStartsAt + next.startMs + 8);
    expect(ffa.game.hexTap!.tapped[player.id]).toEqual(expect.arrayContaining([overlap.id, next.id]));
  });

  it('counts every rapid Quick Draw and Speed Tap submit with no inter-tap drop window', () => {
    const draw = forceKind('quick_draw', '1v1');
    const tapper = draw.game.playerIds[0]!;
    const goAt = draw.game.quickDraw!.goAt;
    for (let i = 0; i < 40; i++) {
      draw.room.submitMinigame(tapper, { gameId: draw.game.id, quickDrawTap: true }, goAt + i);
    }
    expect(draw.game.quickDraw!.taps[tapper]).toBe(40);

    const race = forceKind('speed_tap', 'ffa');
    const runner = race.game.playerIds[0]!;
    for (let i = 0; i < 40; i++) {
      race.room.submitMinigame(runner, { gameId: race.game.id, speedTap: true }, race.game.playStartsAt + i);
    }
    expect(race.game.speedTap!.taps[runner]).toBe(40);
  });
});
