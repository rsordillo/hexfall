import { describe, expect, it } from 'vitest';
import {
  GUESS_NEAREST_BANK,
  botGuessNearest,
  guessNearestError,
  guessNearestHint,
  guessNearestPassed,
  pickGuessNearest,
} from '../server/src/game/guessNearestBank.ts';
import { GUESS_NEAREST_MS } from '../server/src/game/stateMachine.ts';
import { createRng } from '../server/src/game/rng.ts';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function forceDuelGuessNearest(seedStart = 40) {
  for (let seed = seedStart; seed < seedStart + 80; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'guess_nearest');
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === 'guess_nearest');
    if (game) return { room, game };
  }
  throw new Error('Could not roll Guess the Nearest duel');
}

function forceBrawlGuessNearest(seedStart = 80) {
  for (let seed = seedStart; seed < seedStart + 80; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((kind) => kind !== 'guess_nearest');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === 'guess_nearest');
    if (game) return { room, game };
  }
  throw new Error('Could not roll Guess the Nearest brawl');
}

describe('Guess the Nearest bank', () => {
  it('keeps 35-50 unique, unambiguous questions with exact answers and units', () => {
    expect(GUESS_NEAREST_BANK.length).toBeGreaterThanOrEqual(35);
    expect(GUESS_NEAREST_BANK.length).toBeLessThanOrEqual(60);
    const ids = GUESS_NEAREST_BANK.map((question) => question.id);
    const prompts = GUESS_NEAREST_BANK.map((question) => question.prompt.toLowerCase());
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(prompts).size).toBe(prompts.length);
    expect(GUESS_NEAREST_BANK.every((question) => question.prompt && question.unit && Number.isFinite(question.answer) && question.tolerance > 0)).toBe(true);
    expect(GUESS_NEAREST_BANK.find((question) => question.id === 'gn01')?.answer).toBe(88);
    expect(GUESS_NEAREST_BANK.find((question) => question.id === 'gn02')?.answer).toBe(206);
    expect(GUESS_NEAREST_BANK.find((question) => question.id === 'gn03')?.answer).toBe(2007);
    expect(GUESS_NEAREST_BANK.find((question) => question.id === 'gn04')?.answer).toBe(330);
    expect(GUESS_NEAREST_BANK.find((question) => question.id === 'gn46')?.answer).toBe(42.195);
    expect(GUESS_NEAREST_BANK.find((question) => question.id === 'gn52')?.answer).toBe(8849);
  });

  it('does not repeat a question in a match until the bank is exhausted', () => {
    const rng = createRng(9);
    const used = new Set<string>();
    const seen: string[] = [];
    for (let i = 0; i < GUESS_NEAREST_BANK.length; i++) {
      const question = pickGuessNearest(rng, used);
      expect(used.has(question.id)).toBe(false);
      used.add(question.id);
      seen.push(question.id);
    }
    expect(new Set(seen).size).toBe(GUESS_NEAREST_BANK.length);
  });

  it('gives Edge a bracket that contains the answer without revealing it as the midpoint', () => {
    for (const question of GUESS_NEAREST_BANK) {
      const hint = guessNearestHint(question);
      expect(hint.low).toBeLessThan(question.answer);
      expect(hint.high).toBeGreaterThan(question.answer);
      expect((hint.low + hint.high) / 2).not.toBe(question.answer);
    }
  });
});

describe('Guess the Nearest scoring', () => {
  it('scores the closest guess and lets a faster exact-margin tie win', () => {
    const { room, game } = forceDuelGuessNearest();
    const [a, b] = room.players;
    const answer = game.guessNearest!.answer;
    const playAt = game.playStartsAt + 20;
    room.submitMinigame(a!.id, { gameId: game.id, guessNearestGuess: answer + 4 }, playAt);
    room.submitMinigame(b!.id, { gameId: game.id, guessNearestGuess: answer - 4 }, playAt + 80);
    expect(guessNearestError(answer + 4, answer)).toBe(guessNearestError(answer - 4, answer));
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(playAt + 4000);
    const contest = room.toPublicState().roundWashup?.contests.find((item) => item.kind === 'guess_nearest');
    expect(contest?.answers[0]?.answer).toContain(String(answer));
    const winner = contest?.players.find((row) => row.id === a!.id);
    const loser = contest?.players.find((row) => row.id === b!.id);
    expect(winner?.rank).toBe(1);
    expect(loser?.rank).toBe(2);
    expect(winner?.score).toMatch(/4 .+ off/);
  });

  it('lets an exact decimal guess beat an earlier near miss', () => {
    const question = GUESS_NEAREST_BANK.find((item) => item.id === 'gn46')!;
    expect(question.answer).toBe(42.195);
    const { room, game } = forceDuelGuessNearest(70);
    game.guessNearest = { ...question };
    const [a, b] = room.players;
    const playAt = game.playStartsAt + 20;
    room.submitMinigame(a!.id, { gameId: game.id, guessNearestGuess: 42.1954 }, playAt);
    room.submitMinigame(b!.id, { gameId: game.id, guessNearestGuess: 42.195 }, playAt + 80);
    expect(game.results[b!.id]!).toBeGreaterThan(game.results[a!.id]!);
  });

  it('lets a closer guess beat a faster but worse guess', () => {
    const { room, game } = forceDuelGuessNearest(50);
    const [a, b] = room.players;
    const answer = game.guessNearest!.answer;
    const playAt = game.playStartsAt + 20;
    room.submitMinigame(a!.id, { gameId: game.id, guessNearestGuess: answer + 20 }, playAt);
    room.submitMinigame(b!.id, { gameId: game.id, guessNearestGuess: answer + 1 }, playAt + 200);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(playAt + 4000);
    const contest = room.toPublicState().roundWashup?.contests.find((item) => item.kind === 'guess_nearest');
    expect(contest?.players.find((row) => row.id === b!.id)?.rank).toBe(1);
    expect(contest?.players.find((row) => row.id === a!.id)?.rank).toBe(2);
  });

  it('treats a missing guess as a no-show when the timer expires', () => {
    const { room, game } = forceDuelGuessNearest(60);
    const [a, b] = room.players;
    const playAt = game.playStartsAt + 20;
    room.submitMinigame(a!.id, { gameId: game.id, guessNearestGuess: game.guessNearest!.answer }, playAt);
    room.expirePhase(game.playStartsAt + game.durationMs + 50);
    expect(game.submitted[b!.id]).toBe(true);
    expect(game.noShows).toContain(b!.id);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
  });

  it('treats a guess inside the target window as a pass and a miss outside it', () => {
    const question = GUESS_NEAREST_BANK[0]!;
    expect(guessNearestPassed(question.answer, question, false)).toBe(true);
    expect(guessNearestPassed(question.answer + question.tolerance + 1, question, false)).toBe(false);
  });

  it('ranks a three-player brawl by margin', () => {
    const { room, game } = forceBrawlGuessNearest();
    const answer = game.guessNearest!.answer;
    const playAt = game.playStartsAt + 15;
    room.submitMinigame(room.players[0]!.id, { gameId: game.id, guessNearestGuess: answer + 1 }, playAt);
    room.submitMinigame(room.players[1]!.id, { gameId: game.id, guessNearestGuess: answer + 8 }, playAt + 10);
    room.submitMinigame(room.players[2]!.id, { gameId: game.id, guessNearestGuess: answer + 30 }, playAt + 20);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(playAt + 4000);
    const contest = room.toPublicState().roundWashup?.contests.find((item) => item.kind === 'guess_nearest');
    expect(contest?.players.find((row) => row.id === room.players[0]!.id)?.rank).toBe(1);
    expect(contest?.players.find((row) => row.id === room.players[2]!.id)?.rank).toBe(3);
  });
});

describe('Guess the Nearest bots and pacing', () => {
  it('gives bots noisy guesses around the true value instead of the exact answer every time', () => {
    const question = GUESS_NEAREST_BANK[0]!;
    const rng = createRng(123);
    const guesses = Array.from({ length: 40 }, () => botGuessNearest(rng, question));
    expect(guesses.some((guess) => guess !== question.answer)).toBe(true);
    expect(guesses.every((guess) => Number.isFinite(guess))).toBe(true);
    const meanError = guesses.reduce((sum, guess) => sum + Math.abs(guess - question.answer), 0) / guesses.length;
    expect(meanError).toBeGreaterThan(0.4);
    expect(meanError).toBeLessThan(question.tolerance * 4);
  });

  it('uses a generous timer that respects the longer pacing window', () => {
    expect(GUESS_NEAREST_MS).toBeGreaterThanOrEqual(22_000);
    const { game } = forceDuelGuessNearest(70);
    expect(game.durationMs).toBeGreaterThanOrEqual(22_000);
    expect(DUEL_MINI_GAME_KINDS).toContain('guess_nearest');
    expect(BRAWL_MINI_GAME_KINDS).toContain('guess_nearest');
  });

  it('does not reuse a Guess the Nearest question across contests in the same match', () => {
    const first = forceDuelGuessNearest(90);
    const firstId = first.game.guessNearest!.id;
    first.room.usedGuessNearestIds.add(firstId);
    const second = pickGuessNearest(first.room.rng, first.room.usedGuessNearestIds);
    expect(second.id).not.toBe(firstId);
  });
});
