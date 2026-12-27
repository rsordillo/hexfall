import { describe, expect, it } from 'vitest';
import {
  CARD_HL_FLIPS,
  botCardGuess,
  buildDeck,
  cardFlipScore,
  cardHigherLowerResultScore,
  compareGuess,
  shuffleDeck,
} from '../server/src/game/cardHigherLower.ts';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createRng } from '../server/src/game/rng.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function forceCardGame(mode: '1v1' | 'brawl', seedStart = 40) {
  for (let seed = seedStart; seed < seedStart + 80; seed++) {
    const room = makeRoom(mode === '1v1' ? 2 : 3, seed);
    readyAll(room);
    if (mode === 'brawl') {
      for (const player of room.players) room.placePlayer(player.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((kind) => kind !== 'card_higher_lower');
      skipSolos(room);
      resolveEncountersPeacefully(room);
    } else {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'card_higher_lower');
      skipSolos(room);
      room.submitEncounter(room.players[0]!.id, 'fight');
      room.submitEncounter(room.players[1]!.id, 'fight');
      resolveEncountersPeacefully(room);
    }
    const game = room.miniGames.find((item) => item.kind === 'card_higher_lower');
    if (game) return { room, game };
  }
  throw new Error(`Could not roll Higher or Lower ${mode}`);
}

function correctGuess(faceRank: number, nextRank: number): 'higher' | 'lower' {
  return nextRank >= faceRank ? 'higher' : 'lower';
}

describe('Higher or Lower cards', () => {
  it('builds a 52-card deck with 2 low and Ace high', () => {
    const deck = buildDeck();
    expect(deck).toHaveLength(52);
    expect(shuffleDeck(createRng(3))).toHaveLength(52);
    expect(compareGuess({ rank: 2, suit: 'clubs' }, { rank: 14, suit: 'hearts' }, 'higher')).toBe('win');
    expect(compareGuess({ rank: 14, suit: 'spades' }, { rank: 2, suit: 'diamonds' }, 'lower')).toBe('win');
    expect(compareGuess({ rank: 9, suit: 'hearts' }, { rank: 9, suit: 'clubs' }, 'lower')).toBe('push');
    expect(cardFlipScore('push')).toBe(1);
    expect(cardFlipScore('miss')).toBe(0);
  });

  it('lets bots favour the sensible side and still miss sometimes', () => {
    const low = { rank: 2 as const, suit: 'hearts' as const };
    const high = { rank: 14 as const, suit: 'spades' as const };
    const lowGuesses = Array.from({ length: 40 }, (_, index) => botCardGuess(createRng(index + 1), low));
    const highGuesses = Array.from({ length: 40 }, (_, index) => botCardGuess(createRng(index + 80), high));
    expect(lowGuesses.filter((guess) => guess === 'higher').length).toBeGreaterThan(lowGuesses.filter((guess) => guess === 'lower').length);
    expect(highGuesses.filter((guess) => guess === 'lower').length).toBeGreaterThan(highGuesses.filter((guess) => guess === 'higher').length);
  });

  it('scores a duel by points, then faster total answer time', () => {
    const { room, game } = forceCardGame('1v1');
    const [a, b] = game.playerIds;
    expect(game.cardHigherLower?.flipCount).toBe(CARD_HL_FLIPS);
    const prompt = room.syncFor(a!, false).private?.prompt.miniGame?.cardHigherLower;
    expect(prompt?.rankHint).toMatch(/2 low/);
    expect(prompt?.rankHint).toMatch(/Ace high/);
    for (let flip = 0; flip < CARD_HL_FLIPS; flip++) {
      const state = game.cardHigherLower!;
      const next = state.deck[0]!;
      const right = correctGuess(state.face.rank, next.rank);
      const at = (state.flipEndsAt ?? game.playStartsAt) - 2000;
      room.submitMinigame(a!, { gameId: game.id, cardGuess: right }, at);
      room.submitMinigame(b!, { gameId: game.id, cardGuess: right }, at + 400);
      expect(game.cardHigherLower!.phase).toBe('reveal');
      room.tick(game.cardHigherLower!.revealUntil! + 1);
    }
    expect(game.cardHigherLower!.phase).toBe('done');
    expect(game.cardHigherLower!.scores[a!]).toBe(CARD_HL_FLIPS);
    expect(game.cardHigherLower!.scores[b!]).toBe(CARD_HL_FLIPS);
    expect(game.results[a!]!).toBeGreaterThan(game.results[b!]!);
    expect(cardHigherLowerResultScore(5, 1000)).toBeGreaterThan(cardHigherLowerResultScore(4, 100));
  });

  it('charges the full flip timeout when a guess is skipped', () => {
    const { room, game } = forceCardGame('1v1', 120);
    const [answered, skipped] = game.playerIds;
    for (let flip = 0; flip < CARD_HL_FLIPS; flip++) {
      const state = game.cardHigherLower!;
      const next = state.deck[0]!;
      const right = correctGuess(state.face.rank, next.rank);
      const at = (state.flipEndsAt ?? game.playStartsAt) - 2000;
      if (flip < 2) {
        room.submitMinigame(answered!, { gameId: game.id, cardGuess: right }, at);
        room.submitMinigame(skipped!, { gameId: game.id, cardGuess: right }, at + 50);
      } else if (next.rank === state.face.rank) {
        room.tick(state.flipEndsAt! + 1);
      } else {
        const wrong = right === 'higher' ? 'lower' : 'higher';
        room.submitMinigame(answered!, { gameId: game.id, cardGuess: wrong }, at);
        room.tick(state.flipEndsAt! + 1);
      }
      room.tick((game.cardHigherLower!.revealUntil ?? at) + 1);
    }
    expect(game.cardHigherLower!.scores[answered!]).toBe(game.cardHigherLower!.scores[skipped!]);
    expect(game.cardHigherLower!.answerMs[skipped!]!).toBeGreaterThanOrEqual(3 * 4_500);
    expect(game.cardHigherLower!.answerMs[answered!]!).toBeLessThan(game.cardHigherLower!.answerMs[skipped!]!);
    expect(game.results[answered!]!).toBeGreaterThan(game.results[skipped!]!);
  });

  it('ranks a brawl by Higher or Lower points and shows the score on wash-up', () => {
    const { room, game } = forceCardGame('brawl', 90);
    const [lead, mid, last] = game.playerIds;
    for (let flip = 0; flip < CARD_HL_FLIPS; flip++) {
      const state = game.cardHigherLower!;
      const next = state.deck[0]!;
      const right = correctGuess(state.face.rank, next.rank);
      const wrong = right === 'higher' ? 'lower' : 'higher';
      const at = (state.flipEndsAt ?? game.playStartsAt) - 1500;
      room.submitMinigame(lead!, { gameId: game.id, cardGuess: right }, at);
      room.submitMinigame(mid!, { gameId: game.id, cardGuess: flip < 3 ? right : wrong }, at + 20);
      room.submitMinigame(last!, { gameId: game.id, cardGuess: wrong }, at + 40);
      room.tick((game.cardHigherLower!.revealUntil ?? at) + 1);
    }
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase((game.playStartsAt ?? 0) + 40_000);
    const contest = room.toPublicState().roundWashup?.contests.find((item) => item.kind === 'card_higher_lower');
    expect(contest?.players.find((row) => row.id === lead)?.rank).toBe(1);
    expect(contest?.players.find((row) => row.id === last)?.score).toMatch(/0 \/ 5|\/ 5/);
    expect(contest?.players.find((row) => row.id === lead)?.score).toMatch(/5 \/ 5/);
  });
});
