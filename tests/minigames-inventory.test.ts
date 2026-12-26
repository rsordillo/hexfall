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
    room.submitMystery(solo.id, 'open');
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

describe('two-question trivia and estimate scoring', () => {
  it('requires 2/2 trivia answers to pass a solo challenge', () => {
    const { room, solo, game } = forceSoloChallenge(200, 'trivia');
    const first = game.triviaViews[solo.id]![0]!;
    room.submitMinigame(solo.id, { gameId: game.id, triviaIndex: first.answer, elapsedMs: 300 }, game.startedAt + 300);
    expect(solo.miniGameSubmitted).toBe(false);
    expect(room.syncFor(solo.id, false).private?.prompt.miniGame?.trivia?.questionNumber).toBe(2);
    const second = game.triviaViews[solo.id]![1]!;
    room.submitMinigame(solo.id, {
      gameId: game.id,
      triviaIndex: (second.answer + 1) % second.options.length,
      elapsedMs: 300,
    }, game.startedAt + 600);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(solo.edge).toBe(0);
    expect(solo.lives).toBe(2);
  });

  it('scores competitive trivia by correct count then total time', () => {
    let room = makeRoom(2, 102);
    let game = undefined as (typeof room.miniGames)[0] | undefined;
    for (let seed = 102; seed < 180; seed++) {
      room = makeRoom(2, seed);
      readyAll(room);
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((item) => item !== 'trivia');
      skipSolos(room);
      room.submitEncounter(room.players[0]!.id, 'fight');
      room.submitEncounter(room.players[1]!.id, 'fight');
      const murderer = room.players.find((p) => p.role === 'MURDERER' && p.isAlive);
      if (murderer && room.phase === 'ENCOUNTER_DECISION') {
        try { room.skipPoison(murderer.id); } catch { /* optional */ }
      }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(9_000);
      if (room.miniGames[0]?.kind === 'trivia') {
        game = room.miniGames[0];
        break;
      }
    }
    expect(game?.kind).toBe('trivia');
    const a = room.players[0]!;
    const b = room.players[1]!;
    for (let i = 0; i < 2; i++) {
      room.submitMinigame(a.id, { gameId: game!.id, triviaIndex: game!.triviaViews[a.id]![i]!.answer, elapsedMs: 800 });
      const view = game!.triviaViews[b.id]![i]!;
      const choice = i === 0 ? view.answer : (view.answer + 1) % view.options.length;
      room.submitMinigame(b.id, { gameId: game!.id, triviaIndex: choice, elapsedMs: 200 });
    }
    expect(game!.triviaCorrect[a.id]).toBe(2);
    expect(game!.triviaCorrect[b.id]).toBe(1);
    expect(game!.results[a.id]!).toBeGreaterThan(game!.results[b.id]!);
  });

  it('passes solo estimate inside tolerance and widens it with Edge', () => {
    const question = ESTIMATE_BANK[0]!;
    expect(estimateSoloTolerance(question, false)).toBe(120);
    expect(estimateSoloTolerance(question, true)).toBe(180);
    expect(estimateEffectiveError(900, 840, true)).toBeCloseTo(48);
    const { room, solo, game } = forceSoloChallenge(300, 'estimate');
    const answer = game.estimate!.answer;
    room.submitMinigame(solo.id, { gameId: game.id, estimateGuess: answer + game.estimate!.tolerance }, game.startedAt + 300);
    expect(game.estimateGuesses[solo.id]).toBe(answer + game.estimate!.tolerance);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(solo.edge).toBe(1);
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
    expect(player.resources).toEqual({ wood: 2, food: 3, iron: 1 });
    room.craft(player.id, 'medkit');
    expect(player.lives).toBe(4);
    expect(player.resources).toEqual({ wood: 1, food: 1, iron: 1 });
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
