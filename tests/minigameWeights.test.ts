import { describe, expect, it } from 'vitest';
import {
  BRAWL_MINI_GAME_KINDS,
  DUEL_MINI_GAME_KINDS,
  TAP_MINI_GAME_KINDS,
  antiRepeatDecay,
  averageMiniGamePlays,
  brawlMiniGameKinds,
  duelMiniGameKinds,
  effectiveMiniGameWeights,
  incrementMiniGamePlayCounts,
  isTapMiniGame,
  miniGameWeight,
  miniGameWeightsFor,
  pickRotatingKind,
  rememberMiniGameKind,
  tapShare,
  type MiniGamePlayCounts,
} from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';
import { createRng } from '../server/src/game/rng.ts';
import type { MiniGameKind } from '../shared/types.ts';

function simulate(pool: MiniGameKind[], mode: 'duel' | 'brawl', samples = 4000, seed = 2026): MiniGameKind[] {
  const rng = createRng(seed);
  const weights = miniGameWeightsFor(mode);
  let recent: MiniGameKind[] = [];
  const picks: MiniGameKind[] = [];
  for (let i = 0; i < samples; i++) {
    const kind = pickRotatingKind(rng, pool, recent, weights);
    picks.push(kind);
    recent = rememberMiniGameKind(recent, kind, pool.length);
  }
  return picks;
}

function share(picks: MiniGameKind[], kinds: MiniGameKind[]): number {
  return picks.filter((kind) => kinds.includes(kind)).length / picks.length;
}

describe('minigame weighting', () => {
  it('puts Guess the Nearest and Higher or Lower in Duel, Brawl, and Showdown pools without Trivia', () => {
    expect(DUEL_MINI_GAME_KINDS).toContain('guess_nearest');
    expect(BRAWL_MINI_GAME_KINDS).toContain('guess_nearest');
    expect(DUEL_MINI_GAME_KINDS).toContain('pointless');
    expect(BRAWL_MINI_GAME_KINDS).toContain('pointless');
    expect(DUEL_MINI_GAME_KINDS).toContain('card_higher_lower');
    expect(BRAWL_MINI_GAME_KINDS).toContain('card_higher_lower');
    expect(duelMiniGameKinds(false)).toContain('guess_nearest');
    expect(brawlMiniGameKinds(false)).toContain('card_higher_lower');
    expect(duelMiniGameKinds(false)).not.toContain('trivia');
    expect(duelMiniGameKinds(true)).toContain('trivia');
  });

  it('weights Tic-Tac-Toe and Four in a Row up in two-player pools', () => {
    expect(miniGameWeightsFor('duel').tic_tac_toe).toBeGreaterThan(miniGameWeightsFor('duel').hex_tap!);
    expect(miniGameWeightsFor('duel').connect_four).toBeGreaterThan(miniGameWeightsFor('duel').speed_tap!);
  });

  it('picks tap games less often than an even split, and never back-to-back when alternatives exist', () => {
    const duel = simulate(DUEL_MINI_GAME_KINDS, 'duel');
    const brawl = simulate(BRAWL_MINI_GAME_KINDS, 'brawl', 4000, 77);
    const evenDuelTap = TAP_MINI_GAME_KINDS.filter((kind) => DUEL_MINI_GAME_KINDS.includes(kind)).length / DUEL_MINI_GAME_KINDS.length;
    const evenBrawlTap = TAP_MINI_GAME_KINDS.filter((kind) => BRAWL_MINI_GAME_KINDS.includes(kind)).length / BRAWL_MINI_GAME_KINDS.length;
    expect(tapShare(duel)).toBeLessThan(evenDuelTap - 0.12);
    expect(tapShare(brawl)).toBeLessThan(evenBrawlTap - 0.12);
    for (const picks of [duel, brawl]) {
      for (let i = 1; i < picks.length; i++) {
        if (isTapMiniGame(picks[i - 1]!)) expect(isTapMiniGame(picks[i]!)).toBe(false);
      }
    }
  });

  it('favours Tic-Tac-Toe, Four in a Row, Guess the Nearest, and Higher or Lower in live distributions', () => {
    const duel = simulate(DUEL_MINI_GAME_KINDS, 'duel');
    const brawl = simulate(BRAWL_MINI_GAME_KINDS, 'brawl', 4000, 19);
    expect(share(duel, ['tic_tac_toe', 'connect_four'])).toBeGreaterThan(0.18);
    expect(share(duel, ['guess_nearest'])).toBeGreaterThan(0.08);
    expect(share(duel, ['card_higher_lower'])).toBeGreaterThan(0.07);
    expect(share(brawl, ['guess_nearest'])).toBeGreaterThan(0.12);
    expect(share(brawl, ['card_higher_lower'])).toBeGreaterThan(0.12);
    expect(share(duel, ['tic_tac_toe'])).toBeGreaterThan(share(duel, ['speed_tap']));
    expect(share(duel, ['connect_four'])).toBeGreaterThan(share(duel, ['hex_tap']));
    expect(miniGameWeightsFor('duel').card_higher_lower).toBeGreaterThan(miniGameWeightsFor('duel').hex_tap!);
    expect(miniGameWeightsFor('brawl').card_higher_lower).toBeGreaterThan(miniGameWeightsFor('brawl').speed_tap!);
  });

  it('puts Cut the Wire, Hex Snipe, and Four Letter Dash in the right pools with solid weights', () => {
    expect(BRAWL_MINI_GAME_KINDS).toContain('cut_the_wire');
    expect(DUEL_MINI_GAME_KINDS).not.toContain('cut_the_wire');
    expect(DUEL_MINI_GAME_KINDS).toContain('hex_snipe');
    expect(BRAWL_MINI_GAME_KINDS).not.toContain('hex_snipe');
    expect(BRAWL_MINI_GAME_KINDS).toContain('wordle');
    expect(DUEL_MINI_GAME_KINDS).toContain('wordle');
    expect(miniGameWeightsFor('brawl').cut_the_wire).toBe(2.6);
    expect(miniGameWeightsFor('duel').hex_snipe).toBe(2.6);
    expect(miniGameWeightsFor('duel').wordle).toBe(2.6);
    expect(miniGameWeightsFor('brawl').wordle).toBe(2.6);
  });
});

describe('per-player anti-repeat weighting', () => {
  it('decays played games from 1.0x to 0.55x to 0.30x and never hits 0', () => {
    expect(antiRepeatDecay(0)).toBe(1);
    expect(antiRepeatDecay(1)).toBe(0.55);
    expect(antiRepeatDecay(2)).toBeCloseTo(0.3025);
    expect(antiRepeatDecay(3)).toBeCloseTo(0.166375);
    expect(antiRepeatDecay(4)).toBe(0.15);
    expect(antiRepeatDecay(12)).toBe(0.15);
    expect(antiRepeatDecay(12)).toBeGreaterThan(0);
  });

  it('averages play counts across duel and brawl participants', () => {
    const counts: MiniGamePlayCounts = {
      a: { wordle: 2 },
      b: { wordle: 0 },
      c: { wordle: 1 },
    };
    expect(averageMiniGamePlays(counts, ['a', 'b'], 'wordle')).toBe(1);
    expect(averageMiniGamePlays(counts, ['a', 'b', 'c'], 'wordle')).toBe(1);
    const duel = effectiveMiniGameWeights('duel', ['a', 'b'], counts);
    expect(duel.wordle).toBeCloseTo(miniGameWeight('wordle', 'duel') * 0.55);
    const brawl = effectiveMiniGameWeights('brawl', ['a', 'b', 'c'], counts);
    expect(brawl.wordle).toBeCloseTo(miniGameWeight('wordle', 'brawl') * 0.55);
  });

  it('increments participant counts and resets on rematch', () => {
    const counts: MiniGamePlayCounts = {};
    incrementMiniGamePlayCounts(counts, ['a', 'b'], 'hex_snipe');
    incrementMiniGamePlayCounts(counts, ['a'], 'hex_snipe');
    expect(counts.a?.hex_snipe).toBe(2);
    expect(counts.b?.hex_snipe).toBe(1);

    const room = makeRoom(2, 77);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    const kind = room.miniGames[0]!.kind;
    expect(room.miniGamePlayCounts[room.players[0]!.id]?.[kind]).toBe(1);
    room.playAgain();
    expect(room.phase).toBe('LOBBY');
    expect(room.miniGamePlayCounts).toEqual({});
    room.startGame(4_000);
    expect(room.miniGamePlayCounts).toEqual({});
  });
});

