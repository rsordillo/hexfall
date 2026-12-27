import { describe, expect, it } from 'vitest';
import { ESTIMATE_BANK, estimateEffectiveError, estimateSoloTolerance } from '../server/src/game/estimateBank.ts';
import { TRIVIA_BANK } from '../server/src/game/triviaBank.ts';
import { hexDistance, legalMovesFor } from '../server/src/game/mapGen.ts';
import { DUEL_MINI_GAME_KINDS, SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function forceSoloChallenge(seedStart: number, kind: 'trivia' | 'estimate') {
  for (let seed = seedStart; seed < seedStart + 80; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    const solo = room.players[0]!;
    room.placePlayer(solo.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 1, 0);
    room.placePlayer(room.players[2]!.id, -1, 0);
    stayAll(room);
    room.recentSoloKinds[solo.id] = SOLO_MINI_GAME_KINDS.filter((item) => item !== kind);
    room.submitMystery(solo.id, 'play');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((g) => g.mode === 'solo' && g.playerIds.includes(solo.id));
    if (game?.kind === kind) return { room, solo, game };
  }
  throw new Error(`Could not roll a solo ${kind} challenge`);
}

describe('trivia and estimate banks', () => {
  it('keeps a harder trivia bank without trivially easy prompts', () => {
    expect(TRIVIA_BANK.length).toBeGreaterThanOrEqual(80);
    const prompts = TRIVIA_BANK.map((q) => q.prompt.toLowerCase()).join('\n');
    expect(prompts).not.toContain('how many hours are in a day');
    expect(prompts).not.toContain('what is h2o');
    expect(TRIVIA_BANK.some((q) => q.tags.includes('under18'))).toBe(true);
    expect(TRIVIA_BANK.some((q) => q.tags.includes('61+'))).toBe(true);
  });

  it('bundles 35+ estimate questions including the 737 cruise example', () => {
    expect(ESTIMATE_BANK.length).toBeGreaterThanOrEqual(50);
    const jet = ESTIMATE_BANK.find((q) => q.id === 'e01')!;
    expect(jet.answer).toBe(840);
    expect(jet.tolerance).toBe(120);
    expect(jet.unit).toBe('km/h');
  });
});

describe('quiz rounds stay out of live play', () => {
  it('never rolls trivia or estimate as a solo Mystery Game', () => {
    expect(() => forceSoloChallenge(200, 'trivia')).toThrow(/Could not roll/);
    expect(() => forceSoloChallenge(300, 'estimate')).toThrow(/Could not roll/);
    expect(SOLO_MINI_GAME_KINDS).not.toEqual(expect.arrayContaining(['trivia', 'estimate', 'math']));
    expect(DUEL_MINI_GAME_KINDS).not.toEqual(expect.arrayContaining(['trivia', 'estimate', 'math']));
  });
});

describe('immediate powers', () => {
  it('spends resources immediately for Shield and Extra Life, and only spends Double Move on a 2-step lock', () => {
    const room = makeRoom(2, 104);
    readyAll(room);
    const player = room.players[0]!;
    player.resources = { wood: 4, food: 3, iron: 2 };
    player.lives = 3;
    room.craft(player.id, 'shield');
    expect(player.shields).toBe(1);
    expect(player.resources).toEqual({ wood: 2, food: 2, iron: 1 });
    room.craft(player.id, 'medkit');
    expect(player.lives).toBe(4);
    expect(player.resources).toEqual({ wood: 1, food: 0, iron: 0 });
    player.resources = { wood: 1, food: 1, iron: 1 };
    room.usePower(player.id, 'doubleMove');
    expect(player.doubleMoveArmed).toBe(true);
    expect(player.resources).toEqual({ wood: 1, food: 1, iron: 1 });
    const legal = legalMovesFor({ q: player.q, r: player.r }, room.map, 2);
    const far = legal.find((h) => hexDistance(h, { q: player.q, r: player.r }) === 2)!;
    room.submitMove(player.id, far);
    room.submitMove(room.players[1]!.id, { q: room.players[1]!.q, r: room.players[1]!.r });
    expect(player.resources).toEqual({ wood: 0, food: 0, iron: 0 });
    expect(player.q).toBe(far.q);
    expect(player.r).toBe(far.r);
  });

  it('cancels Double Move without spending resources', () => {
    const room = makeRoom(2, 105);
    readyAll(room);
    const player = room.players[0]!;
    player.resources = { wood: 1, food: 1, iron: 1 };
    room.usePower(player.id, 'doubleMove');
    expect(player.doubleMoveArmed).toBe(true);
    room.usePower(player.id, 'doubleMove');
    expect(player.doubleMoveArmed).toBe(false);
    expect(player.resources).toEqual({ wood: 1, food: 1, iron: 1 });
  });
});
