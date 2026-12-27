import { describe, expect, it } from 'vitest';
import { applyHexTapScore, generateHexTapSchedule, HEX_TAP_COUNT, HEX_TAP_GOLD_HOLD_MS, HEX_TAP_MS } from '../server/src/game/hexTap.ts';
import { DUEL_MINI_GAME_KINDS, FFA_MINI_GAME_KINDS, SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createRng } from '../server/src/game/rng.ts';
import { QUICK_DRAW_TAP_WINDOW_MS, quickDrawMatchWinner, quickDrawRoundWinner } from '../server/src/game/quickDraw.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';

function forceKind(kind: MiniGameKind, mode: 'solo' | 'ffa' | '1v1') {
  for (let seed = 40; seed < 220; seed++) {
    const count = mode === 'solo' ? 3 : mode === 'ffa' ? 3 : 2;
    const room = makeRoom(count, seed);
    readyAll(room);
    if (mode === 'solo') {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 1, 0);
      room.placePlayer(room.players[2]!.id, -1, 0);
      stayAll(room);
      room.recentSoloKinds[room.players[0]!.id] = SOLO_MINI_GAME_KINDS.filter((item) => item !== kind);
      room.players[0]!.mysteryKind = kind;
      room.submitMystery(room.players[0]!.id, 'play');
      skipSolos(room);
    } else if (mode === 'ffa') {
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

describe('hex tap and quick draw', () => {
  it('builds a 10s hex schedule with gold and bomb beats', () => {
    const schedule = generateHexTapSchedule(createRng(7));
    expect(schedule.length).toBeGreaterThan(8);
    expect(schedule.every((beat) => beat.hex >= 0 && beat.hex < HEX_TAP_COUNT)).toBe(true);
    expect(schedule.some((beat) => beat.kind === 'gold')).toBe(true);
    expect(schedule.some((beat) => beat.kind === 'bomb')).toBe(true);
    expect(schedule.at(-1)!.endMs).toBeLessThanOrEqual(HEX_TAP_MS);
    expect(schedule.filter((beat) => beat.kind === 'gold').every((beat) => beat.endMs - beat.startMs >= HEX_TAP_GOLD_HOLD_MS - 1 || beat.endMs === HEX_TAP_MS)).toBe(true);
    expect(HEX_TAP_GOLD_HOLD_MS).toBeGreaterThanOrEqual(1000);
    expect(applyHexTapScore(3, 'gold')).toBe(4);
    expect(applyHexTapScore(3, 'bomb')).toBe(2);
  });

  it('scores Hex Tap gold and bombs for solo and FFA', () => {
    const solo = forceKind('hex_tap', 'solo');
    const gold = solo.game.hexTap!.schedule.find((beat) => beat.kind === 'gold')!;
    solo.room.submitMinigame(solo.room.players[0]!.id, {
      gameId: solo.game.id,
      hexTap: gold.hex,
      elapsedMs: gold.startMs + 20,
    }, solo.game.startedAt + gold.startMs + 20);
    expect(solo.game.hexTap!.scores[solo.room.players[0]!.id]).toBe(1);
    solo.room.submitMinigame(solo.room.players[0]!.id, { gameId: solo.game.id, hexTapDone: true }, solo.game.startedAt + 10_000);
    expect(solo.game.submitted[solo.room.players[0]!.id]).toBe(true);

    const ffa = forceKind('hex_tap', 'ffa');
    const bomb = ffa.game.hexTap!.schedule.find((beat) => beat.kind === 'bomb')!;
    ffa.room.submitMinigame(ffa.room.players[0]!.id, {
      gameId: ffa.game.id,
      hexTap: bomb.hex,
      elapsedMs: bomb.startMs + 10,
    }, ffa.game.startedAt + bomb.startMs + 10);
    expect(ffa.game.hexTap!.scores[ffa.room.players[0]!.id]).toBe(-1);
  });

  it('treats early Quick Draw taps as fouls and fastest valid tap as the round winner', () => {
    expect(quickDrawRoundWinner({ a: 180, b: 240 }, { a: false, b: false }, ['a', 'b'])).toBe('a');
    expect(quickDrawRoundWinner({ a: -1, b: 210 }, { a: true, b: false }, ['a', 'b'])).toBe('b');
    expect(quickDrawMatchWinner({ a: 2, b: 1 }, ['a', 'b'])).toBe('a');

    const duel = forceKind('quick_draw', '1v1');
    const game = duel.game;
    const [a, b] = duel.room.players;
    duel.room.submitMinigame(a!.id, { gameId: game.id, quickDrawTap: true, falseStart: true }, game.quickDraw!.drawAt - 50);
    duel.room.submitMinigame(b!.id, { gameId: game.id, quickDrawTap: true, reactionMs: 190 }, game.quickDraw!.drawAt + 190);
    expect(game.quickDraw!.fouls[a!.id]).toBe(true);
    expect(game.quickDraw!.scores[b!.id]).toBe(1);
  });

  it('rejects a Quick Draw tap after its window even before the room tick', () => {
    const { room, game } = forceKind('quick_draw', 'ffa');
    const [id] = game.playerIds;
    const late = game.quickDraw!.drawAt + QUICK_DRAW_TAP_WINDOW_MS;
    expect(() => room.submitMinigame(id!, { gameId: game.id, quickDrawTap: true, reactionMs: 200 }, late)).toThrow('Time is up');
    expect(game.quickDraw!.taps[id!]).toBeNull();
  });

  it('finishes a bot-only Quick Draw without a presentation wait', () => {
    const { room, game } = forceKind('quick_draw', 'ffa');
    for (const [index, player] of room.players.entries()) {
      player.isBot = true;
      room.submitMinigame(player.id, { gameId: game.id, quickDrawTap: true, reactionMs: 200 + index }, game.quickDraw!.drawAt + 201);
    }
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
  });

  it('does not award Quick Draw points or a reaction time to a missing player', () => {
    const duel = forceKind('quick_draw', '1v1');
    const [early, missing] = duel.game.playerIds;
    const state = duel.game.quickDraw!;
    duel.room.submitMinigame(early!, { gameId: duel.game.id, quickDrawTap: true }, state.drawAt - 1);
    duel.room.tick(state.drawAt + QUICK_DRAW_TAP_WINDOW_MS);
    expect(state.taps[missing!]).toBeNull();
    expect(state.scores[missing!]).toBe(0);

    const ffa = forceKind('quick_draw', 'ffa');
    const [real, absent] = ffa.game.playerIds;
    const drawAt = ffa.game.quickDraw!.drawAt;
    ffa.room.submitMinigame(real!, { gameId: ffa.game.id, quickDrawTap: true, reactionMs: 1200 }, drawAt + 1200);
    ffa.room.expirePhase(drawAt + 1201);
    expect(ffa.game.quickDraw!.winnerId).toBe(real);
    expect(ffa.room.toPublicState().roundWashup?.contests[0]?.players.find((row) => row.id === absent)).toMatchObject({
      noShow: true,
      score: null,
    });
  });
});
