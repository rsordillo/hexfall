import { describe, expect, it } from 'vitest';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { evaluateWordleGuess } from '../shared/wordle.ts';
import { compareWordleProgress } from '../server/src/game/wordle.ts';
import { wordleBankSize } from '../server/src/game/wordleBank.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function forceBrawl() {
  for (let seed = 10; seed < 240; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== 'wordle');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === 'wordle');
    if (game) return { room, game };
  }
  throw new Error('Could not roll wordle brawl');
}

function startDuel(seedStart = 2100) {
  for (let seed = seedStart; seed < seedStart + 260; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'wordle');
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    const murderer = room.players.find((p) => p.role === 'MURDERER' && p.isAlive);
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.miniGames[0]?.kind === 'wordle') return room;
  }
  throw new Error('Could not roll a wordle duel');
}

describe('wordle', () => {
  it('scores duplicate letters with standard green/yellow/gray rules', () => {
    expect(evaluateWordleGuess('TREE', 'TREE')).toEqual(['green', 'green', 'green', 'green']);
    expect(evaluateWordleGuess('EELS', 'ELSE')).toEqual(['green', 'yellow', 'yellow', 'yellow']);
    expect(evaluateWordleGuess('ALLE', 'BALL')).toEqual(['yellow', 'yellow', 'green', 'gray']);
    expect(evaluateWordleGuess('BOOK', 'COOL')).toEqual(['gray', 'green', 'green', 'gray']);
    expect(evaluateWordleGuess('XXXX', 'TREE')).toEqual(['gray', 'gray', 'gray', 'gray']);
    expect(compareWordleProgress(
      { solved: false, guesses: [] },
      { solved: false, guesses: [] },
    )).toBe(0);
    expect(wordleBankSize()).toBeGreaterThanOrEqual(150);
    expect(wordleBankSize()).toBeLessThanOrEqual(220);
    expect(BRAWL_MINI_GAME_KINDS).toContain('wordle');
    expect(DUEL_MINI_GAME_KINDS).toContain('wordle');
  });

  it('ends a Brawl as soon as N-1 players solve and the last player loses', () => {
    const { room, game } = forceBrawl();
    const secret = game.wordle!.secret;
    const [a, b, c] = game.playerIds;
    room.submitMinigame(a!, { gameId: game.id, wordleGuess: secret }, game.playStartsAt + 20);
    expect(game.wordle!.revealed).toBe(false);
    room.submitMinigame(b!, { gameId: game.id, wordleGuess: secret }, game.playStartsAt + 40);
    expect(game.wordle!.revealed).toBe(true);
    expect(game.wordle!.loserId).toBe(c);
    expect(game.wordle!.solved[c!]).toBe(false);
  });

  it('lets the first duel solver win immediately', () => {
    const room = startDuel();
    const game = room.miniGames[0]!;
    const [a, b] = game.playerIds;
    room.submitMinigame(a!, { gameId: game.id, wordleGuess: game.wordle!.secret }, game.playStartsAt + 25);
    expect(game.wordle!.revealed).toBe(true);
    expect(game.wordle!.winnerId).toBe(a);
    expect(game.wordle!.loserId).toBe(b);
  });

  it('resolves a timeout by best guess progress and hides letters on the host', () => {
    const room = startDuel(2400);
    const game = room.miniGames[0]!;
    const [a, b] = game.playerIds;
    const secret = game.wordle!.secret;
    const weak = secret === 'FIRE' ? 'GOLD' : 'FIRE';
    room.submitMinigame(a!, { gameId: game.id, wordleGuess: secret[0] + 'AAA' }, game.playStartsAt + 30);
    room.submitMinigame(b!, { gameId: game.id, wordleGuess: weak }, game.playStartsAt + 50);
    const host = room.toPublicState(game.playStartsAt + 60).miniGames[0]!;
    const encoded = JSON.stringify(host.wordle);
    expect(host.wordle?.secret).toBeNull();
    expect(encoded).not.toContain(secret);
    for (const id of game.playerIds) {
      for (const guess of game.wordle!.guesses[id] ?? []) {
        expect(encoded.includes(`"${guess.word}"`)).toBe(false);
      }
    }
    room.tick((game.wordle!.endsAt ?? 0) + 1);
    expect(game.wordle!.revealed).toBe(true);
    expect(room.toPublicState().miniGames[0]?.wordle?.secret).toBe(secret);
  });

  it('draws an idle duel timeout instead of awarding a NaN winner', () => {
    const room = startDuel(2700);
    const game = room.miniGames[0]!;
    room.tick((game.wordle!.endsAt ?? 0) + 1);
    expect(game.wordle!.revealed).toBe(true);
    expect(game.wordle!.draw).toBe(true);
    expect(game.wordle!.winnerId).toBeNull();
  });
});
