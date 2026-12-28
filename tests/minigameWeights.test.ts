import { describe, expect, it } from 'vitest';
import {
  BRAWL_MINI_GAME_KINDS,
  DUEL_MINI_GAME_KINDS,
  TAP_MINI_GAME_KINDS,
  brawlMiniGameKinds,
  duelMiniGameKinds,
  isTapMiniGame,
  miniGameWeightsFor,
  pickRotatingKind,
  rememberMiniGameKind,
  tapShare,
} from '../server/src/game/miniGameRotation.ts';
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

  it('weights Tic-Tac-Toe and Connect 4 up in two-player pools', () => {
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

  it('favours Tic-Tac-Toe, Connect 4, Guess the Nearest, and Higher or Lower in live distributions', () => {
    const duel = simulate(DUEL_MINI_GAME_KINDS, 'duel');
    const brawl = simulate(BRAWL_MINI_GAME_KINDS, 'brawl', 4000, 19);
    expect(share(duel, ['tic_tac_toe', 'connect_four'])).toBeGreaterThan(0.22);
    expect(share(duel, ['guess_nearest'])).toBeGreaterThan(0.08);
    expect(share(duel, ['card_higher_lower'])).toBeGreaterThan(0.07);
    expect(share(brawl, ['guess_nearest'])).toBeGreaterThan(0.12);
    expect(share(brawl, ['card_higher_lower'])).toBeGreaterThan(0.12);
    expect(share(duel, ['tic_tac_toe'])).toBeGreaterThan(share(duel, ['speed_tap']));
    expect(share(duel, ['connect_four'])).toBeGreaterThan(share(duel, ['hex_tap']));
    expect(miniGameWeightsFor('duel').card_higher_lower).toBeGreaterThan(miniGameWeightsFor('duel').hex_tap!);
    expect(miniGameWeightsFor('brawl').card_higher_lower).toBeGreaterThan(miniGameWeightsFor('brawl').speed_tap!);
  });
});
