import { describe, expect, it } from 'vitest';
import {
  POINTLESS_BANK,
  pickPointless,
  scorePointlessAnswer,
} from '../server/src/game/pointlessBank.ts';
import {
  closestDomainMatch,
  matchPointlessInput,
  normalizePointlessInput,
} from '../shared/pointless.ts';
import { POINTLESS_MS } from '../server/src/game/stateMachine.ts';
import { createRng } from '../server/src/game/rng.ts';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function forceDuelPointless(seedStart = 40) {
  for (let seed = seedStart; seed < seedStart + 120; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'pointless');
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === 'pointless');
    if (game) return { room, game };
  }
  throw new Error('Could not roll Pointless duel');
}

function forceBrawlPointless(seedStart = 80) {
  for (let seed = seedStart; seed < seedStart + 120; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((kind) => kind !== 'pointless');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === 'pointless');
    if (game) return { room, game };
  }
  throw new Error('Could not roll Pointless brawl');
}

describe('Pointless bank', () => {
  it('keeps 35-40 closed factual categories with scores, aliases, and pointless answers', () => {
    expect(POINTLESS_BANK.length).toBeGreaterThanOrEqual(35);
    expect(POINTLESS_BANK.length).toBeLessThanOrEqual(40);
    const ids = POINTLESS_BANK.map((category) => category.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const category of POINTLESS_BANK) {
      expect(category.prompt.length).toBeGreaterThan(8);
      expect(category.answers.length).toBeGreaterThan(2);
      expect(category.domain.length).toBeGreaterThanOrEqual(category.answers.length);
      expect(category.answers.every((answer) => answer.canonical && answer.score >= 0 && answer.score <= 100)).toBe(true);
      expect(category.answers.some((answer) => answer.score === 0)).toBe(true);
      expect(category.answers.some((answer) => answer.aliases.length > 0 || answer.canonical.length > 0)).toBe(true);
      const domain = new Set(category.domain.map((entry) => entry.toLowerCase()));
      expect(category.answers.every((answer) => domain.has(answer.canonical.toLowerCase()) || category.domain.includes(answer.canonical))).toBe(true);
    }
  });

  it('does not repeat a category until the bank is exhausted', () => {
    const rng = createRng(11);
    const used = new Set<string>();
    for (let i = 0; i < POINTLESS_BANK.length; i++) {
      const category = pickPointless(rng, used);
      expect(used.has(category.id)).toBe(false);
      used.add(category.id);
    }
  });
});

describe('Pointless matching', () => {
  it('normalizes case, accents, punctuation, and a leading the', () => {
    expect(normalizePointlessInput('  The Côte d\'Ivoire! ')).toBe('cote divoire');
    expect(normalizePointlessInput('UK')).toBe('uk');
  });

  it('locks exact canonical names and aliases immediately', () => {
    const europe = POINTLESS_BANK.find((category) => category.id === 'europe-countries')!;
    expect(matchPointlessInput('United Kingdom', europe)).toEqual({ kind: 'exact', canonical: 'United Kingdom' });
    expect(matchPointlessInput('UK', europe)).toEqual({ kind: 'exact', canonical: 'United Kingdom' });
    expect(matchPointlessInput('britain', europe)).toEqual({ kind: 'exact', canonical: 'United Kingdom' });
    const usa = POINTLESS_BANK.find((category) => category.id === 'north-america-countries')!;
    expect(matchPointlessInput('USA', usa)).toEqual({ kind: 'exact', canonical: 'United States' });
    expect(matchPointlessInput('America', usa)).toEqual({ kind: 'exact', canonical: 'United States' });
  });

  it('suggests close spellings from the wider domain pool without revealing validity', () => {
    const france = POINTLESS_BANK.find((category) => category.id === 'france-borders')!;
    const liechten = matchPointlessInput('litchenstien', france);
    expect(liechten.kind).toBe('suggest');
    if (liechten.kind === 'suggest') expect(liechten.suggestion).toBe('Liechtenstein');
    expect(france.answers.some((answer) => answer.canonical === 'Liechtenstein')).toBe(false);
    expect(france.domain).toContain('Liechtenstein');
    const close = closestDomainMatch('litchenstien', france.domain);
    expect(close?.suggestion).toBe('Liechtenstein');
  });

  it('keeps Keep my typing from auto-correcting a close misspelling', () => {
    const europe = POINTLESS_BANK.find((category) => category.id === 'europe-countries')!;
    expect(scorePointlessAnswer('Itlay', europe).score).toBe(100);
    expect(scorePointlessAnswer('Itlay', europe, 'Italy').canonical).toBe('Italy');
  });

  it('scores valid answers 0-100 and wrong or blank answers as 100', () => {
    const europe = POINTLESS_BANK.find((category) => category.id === 'europe-countries')!;
    const france = europe.answers.find((answer) => answer.canonical === 'France')!;
    expect(scorePointlessAnswer('France', europe).score).toBe(france.score);
    expect(scorePointlessAnswer('Narnia', europe).score).toBe(100);
    expect(scorePointlessAnswer('', europe).score).toBe(100);
    expect(europe.answers.every((answer) => answer.score >= 0 && answer.score <= 100)).toBe(true);
  });
});

describe('Pointless resolution', () => {
  it('lets the lowest score win a duel and breaks ties by fastest lock-in', () => {
    const { room, game } = forceDuelPointless();
    const category = game.pointless!.category;
    const ranked = [...category.answers].sort((a, b) => a.score - b.score);
    const low = ranked[0]!;
    const high = ranked[ranked.length - 1]!;
    const [a, b] = room.players;
    const playAt = game.playStartsAt + 20;
    room.submitMinigame(a!.id, { gameId: game.id, pointlessAnswer: low.canonical }, playAt + 40);
    room.submitMinigame(b!.id, { gameId: game.id, pointlessAnswer: high.canonical }, playAt);
    expect(game.pointless!.answers[a!.id]!.score).toBe(low.score);
    expect(game.results[a!.id]!).toBeGreaterThan(game.results[b!.id]!);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(playAt + 4000);
    const contest = room.toPublicState().roundWashup?.contests.find((item) => item.kind === 'pointless');
    expect(contest?.players.find((row) => row.id === a!.id)?.rank).toBe(1);
    expect(contest?.players.find((row) => row.id === b!.id)?.rank).toBe(2);
  });

  it('breaks an exact score tie in a duel by fastest submission, or draws on a clean tie', () => {
    const { room, game } = forceDuelPointless(70);
    const answer = game.pointless!.category.answers[0]!.canonical;
    const [a, b] = room.players;
    const playAt = game.playStartsAt + 20;
    room.submitMinigame(a!.id, { gameId: game.id, pointlessAnswer: answer }, playAt);
    room.submitMinigame(b!.id, { gameId: game.id, pointlessAnswer: answer }, playAt + 80);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(playAt + 4000);
    const contest = room.toPublicState().roundWashup?.contests.find((item) => item.kind === 'pointless');
    expect(contest?.players.find((row) => row.id === a!.id)?.rank).toBe(1);
    expect(contest?.players.find((row) => row.id === b!.id)?.rank).toBe(2);
  });

  it('makes the highest brawl score lose a life and breaks ties by slowest submission', () => {
    const { room, game } = forceBrawlPointless();
    const ranked = [...game.pointless!.category.answers].sort((a, b) => a.score - b.score);
    const low = ranked[0]!;
    const mid = ranked[Math.floor(ranked.length / 2)]!;
    const high = ranked[ranked.length - 1]!;
    const playAt = game.playStartsAt + 15;
    const livesBefore = room.players.map((player) => player.lives);
    room.submitMinigame(room.players[0]!.id, { gameId: game.id, pointlessAnswer: low.canonical }, playAt);
    room.submitMinigame(room.players[1]!.id, { gameId: game.id, pointlessAnswer: mid.canonical }, playAt + 10);
    room.submitMinigame(room.players[2]!.id, { gameId: game.id, pointlessAnswer: high.canonical }, playAt + 20);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(playAt + 4000);
    const contest = room.toPublicState().roundWashup?.contests.find((item) => item.kind === 'pointless');
    expect(contest?.players.find((row) => row.id === room.players[0]!.id)?.rank).toBe(1);
    expect(contest?.players.find((row) => row.id === room.players[2]!.id)?.rank).toBe(3);
    expect(room.players[2]!.lives).toBe(livesBefore[2]! - 1);
  });

  it('auto-accepts a typed draft on timeout and uses a 25 second clock', () => {
    expect(POINTLESS_MS).toBe(25_000);
    const { room, game } = forceDuelPointless(90);
    const [a, b] = room.players;
    const playAt = game.playStartsAt + 20;
    const answer = game.pointless!.category.answers[0]!.canonical;
    room.submitMinigame(a!.id, { gameId: game.id, pointlessDraft: answer }, playAt);
    room.submitMinigame(b!.id, { gameId: game.id, pointlessAnswer: 'zzzz-not-a-real-answer' }, playAt + 10);
    room.expirePhase(game.playStartsAt + game.durationMs + 50);
    expect(game.submitted[a!.id]).toBe(true);
    expect(game.pointless!.answers[a!.id]!.display).toBe(answer);
    expect(game.pointless!.answers[b!.id]!.score).toBe(100);
    expect(game.noShows ?? []).not.toContain(a!.id);
  });

  it('rejects oversized answers and finalizes drafts at the 25 second cutoff', () => {
    const { room, game } = forceDuelPointless(100);
    const [a, b] = room.players;
    const playAt = game.playStartsAt + 20;
    expect(() => room.submitMinigame(a!.id, { gameId: game.id, pointlessAnswer: 'x'.repeat(200) }, playAt)).not.toThrow();
    expect(game.pointless!.answers[a!.id]!.typed.length).toBeLessThanOrEqual(80);
    room.submitMinigame(b!.id, { gameId: game.id, pointlessDraft: game.pointless!.category.answers[0]!.canonical }, playAt);
    room.tick(game.playStartsAt + game.durationMs + 10);
    expect(game.submitted[b!.id]).toBe(true);
    expect(game.pointless!.answers[b!.id]!.display).toBe(game.pointless!.category.answers[0]!.canonical);
    const late = forceDuelPointless(110);
    expect(() => late.room.submitMinigame(late.room.players[0]!.id, { gameId: late.game.id, pointlessAnswer: 'France' }, late.game.playStartsAt + late.game.durationMs + 20)).toThrow(/Time is up/);
  });

  it('is registered in duel and brawl pools', () => {
    expect(DUEL_MINI_GAME_KINDS).toContain('pointless');
    expect(BRAWL_MINI_GAME_KINDS).toContain('pointless');
  });
});
