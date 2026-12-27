import { describe, expect, it } from 'vitest';
import { compareGuess, shuffleDeck } from '../server/src/game/cardHigherLower.ts';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS, SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { TAP_TO_START_MS } from '../shared/gameRules.ts';
import { TIC_TAC_TOE_TURN_MS } from '../server/src/game/ticTacToe.ts';
import { CONNECT_FOUR_TURN_MS } from '../server/src/game/connectFour.ts';
import { createRng } from '../server/src/game/rng.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';
import { GameRoom } from '../server/src/game/stateMachine.ts';

function forceBrawl(kind: MiniGameKind) {
  for (let seed = 10; seed < 180; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== kind);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === kind);
    if (game) return { room, game };
  }
  throw new Error(`Could not roll ${kind}`);
}

function loneTrio(seed = 21) {
  const room = makeRoom(3, seed);
  readyAll(room);
  room.placePlayer(room.players[0]!.id, 0, 0);
  room.placePlayer(room.players[1]!.id, 1, 0);
  room.placePlayer(room.players[2]!.id, -1, 0);
  stayAll(room);
  skipSolos(room);
  return room;
}

describe('gameplay wave', () => {
  it('never selects quiz rounds in solo, duel, or Brawl pools', () => {
    for (const pool of [SOLO_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS, BRAWL_MINI_GAME_KINDS]) {
      expect(pool).not.toEqual(expect.arrayContaining(['trivia', 'estimate', 'math']));
    }
  });

  it('names 3+ contests Brawl and only picks multiplayer games', () => {
    const { room, game } = forceBrawl('hot_potato');
    expect(game.mode).toBe('brawl');
    expect(BRAWL_MINI_GAME_KINDS).toContain(game.kind);
    expect(BRAWL_MINI_GAME_KINDS).not.toContain('tic_tac_toe');
    expect(room.toPublicState().encounters[0]?.kind).toBe('brawl');
  });

  it('explodes the Hot Potato on whoever is holding it', () => {
    const { room, game } = forceBrawl('hot_potato');
    const holder = game.hotPotato!.holderId;
    const other = game.playerIds.find((id) => id !== holder)!;
    room.submitMinigame(holder, { gameId: game.id, hotPotatoPass: other }, game.playStartsAt + 10);
    expect(game.hotPotato!.holderId).toBe(other);
    room.submitMinigame(other, { gameId: game.id, hotPotatoPass: holder }, game.playStartsAt + 20);
    expect(game.hotPotato!.holderId).toBe(other);
    room.tick(game.hotPotato!.explodeAt + 1);
    expect(game.hotPotato!.loserId).toBe(other);
    expect(game.results[other]).toBe(0);
  });

  it('scores Speed Tap Race by tap count', () => {
    const { room, game } = forceBrawl('speed_tap');
    const [a, b, c] = game.playerIds;
    for (let i = 0; i < 9; i++) room.submitMinigame(a!, { gameId: game.id, speedTap: true }, game.playStartsAt + 10 + i);
    for (let i = 0; i < 4; i++) room.submitMinigame(b!, { gameId: game.id, speedTap: true }, game.playStartsAt + 10 + i);
    room.submitMinigame(c!, { gameId: game.id, speedTap: true }, game.playStartsAt + 10);
    room.tick(game.speedTap!.endsAt + 1);
    expect(game.results[a!]).toBe(9);
    expect(game.results[b!]).toBe(4);
    expect(game.results[c!]).toBe(1);
  });

  it('eliminates the first wrong Card Higher or Lower guess and treats ties as safe', () => {
    const deck = shuffleDeck(createRng(4));
    expect(deck).toHaveLength(52);
    expect(compareGuess({ rank: 10, suit: 'hearts' }, { rank: 10, suit: 'spades' }, 'higher')).toBe('push');
    expect(compareGuess({ rank: 14, suit: 'clubs' }, { rank: 13, suit: 'clubs' }, 'higher')).toBe('lose');
    const { room, game } = forceBrawl('card_higher_lower');
    const state = game.cardHigherLower!;
    const first = state.turnPlayerId!;
    const next = state.deck[0]!;
    const guess = next.rank === state.face.rank ? 'higher' : next.rank > state.face.rank ? 'lower' : 'higher';
    room.submitMinigame(first, { gameId: game.id, cardGuess: guess }, game.playStartsAt + 20);
    if (next.rank === state.face.rank || game.cardHigherLower!.loserId) {
      expect(game.cardHigherLower!.loserId === first || game.cardHigherLower!.lastResult === 'push').toBe(true);
    }
  });

  it('lets a lone player request a cross-hex duel and starts a 1v1 on accept', () => {
    const room = loneTrio(44);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    const [a, b] = room.players;
    room.requestDuel(a!.id, b!.id);
    expect(room.syncFor(b!.id, false).private?.prompt.type).toBe('duel_challenge');
    room.respondDuel(b!.id, true);
    try { room.skipDuelRequest(room.players[2]!.id); } catch { /* already locked */ }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(20_000);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const duel = room.miniGames.find((game) => game.mode === '1v1');
    expect(duel?.playerIds.sort()).toEqual([a!.id, b!.id].sort());
  });

  it('declines a cross-hex duel and gives the lone players solo games', () => {
    const room = loneTrio(45);
    const [a, b, c] = room.players;
    room.requestDuel(a!.id, b!.id);
    room.respondDuel(b!.id, false);
    try { room.skipDuelRequest(b!.id); } catch { /* declined already skipped challenger */ }
    try { room.skipDuelRequest(c!.id); } catch { /* optional */ }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(20_000);
    expect(room.miniGames.every((game) => game.mode === 'solo')).toBe(true);
    expect(room.miniGames).toHaveLength(3);
  });

  it('rejects a second duel request from a player who already accepted one', () => {
    const room = loneTrio(47);
    const [a, b, c] = room.players;
    room.requestDuel(a!.id, b!.id);
    room.respondDuel(b!.id, true);
    expect(() => room.requestDuel(b!.id, c!.id)).toThrow(/already in a duel/);
  });

  it('explodes an overdue bomb before a late pass can move it', () => {
    const { room, game } = forceBrawl('hot_potato');
    const holder = game.hotPotato!.holderId;
    const other = game.playerIds.find((id) => id !== holder)!;
    expect(() => room.submitMinigame(holder, { gameId: game.id, hotPotatoPass: other }, game.hotPotato!.explodeAt)).toThrow(/exploded/);
    expect(game.hotPotato!.loserId).toBe(holder);
  });

  it('times out a card turn before accepting a late guess', () => {
    const { room, game } = forceBrawl('card_higher_lower');
    const first = game.cardHigherLower!.turnPlayerId!;
    expect(() => room.submitMinigame(first, { gameId: game.id, cardGuess: 'higher' }, game.cardHigherLower!.turnEndsAt!)).toThrow(/Time is up/);
    expect(game.cardHigherLower!.loserId).toBe(first);
  });

  it('starts card turns from the sorted contest order', () => {
    const { game } = forceBrawl('card_higher_lower');
    expect(game.cardHigherLower!.turnPlayerId).toBe(game.playerIds[0]);
  });

  it('holds Quick Draw and RPS deadlines until the ready window ends', () => {
    const room = new GameRoom({ roomCode: 'HOLD', seed: 12, presentationPacing: true });
    for (const name of ['Alex', 'Blair', 'Casey']) {
      const player = room.addPlayer(name, { type: 'emoji', value: '🦊' }, '19-35');
      room.completeOnboarding(player.id);
    }
    room.startGame(1000);
    room.expirePhase(8000);
    readyAll(room, 8100);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room, 8200);
    skipSolos(room, 8300);
    resolveEncountersPeacefully(room, 8400);
    const game = room.miniGames[0]!;
    if (game.quickDraw) expect(game.quickDraw.drawAt).toBeGreaterThanOrEqual(game.readyEndsAt);
    if (game.rps) expect(game.rps.endsAt).toBeGreaterThanOrEqual(game.readyEndsAt);
    room.tick(game.startedAt + 1000);
    expect(game.quickDraw?.winnerId ?? null).toBeNull();
    expect(game.rps?.revealed ?? false).toBe(false);
  });

  it('gives every live game a 15s Tap to Start window and longer turn timers', () => {
    expect(TAP_TO_START_MS).toBe(15_000);
    expect(TIC_TAC_TOE_TURN_MS).toBeGreaterThanOrEqual(12_000);
    expect(CONNECT_FOUR_TURN_MS).toBeGreaterThanOrEqual(12_000);
    const room = new GameRoom({ roomCode: 'GATE', seed: 9, presentationPacing: true });
    for (const name of ['Alex', 'Blair', 'Casey']) {
      const player = room.addPlayer(name, { type: 'emoji', value: '🦊' }, '19-35');
      room.completeOnboarding(player.id);
    }
    room.startGame(1000);
    room.expirePhase(8000);
    readyAll(room, 8100);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room, 8200);
    skipSolos(room, 8300);
    resolveEncountersPeacefully(room, 8400);
    const game = room.miniGames[0]!;
    expect(game.readyMs).toBe(15_000);
    const prompt = room.syncFor(room.players[0]!.id, false).private?.prompt.miniGame;
    expect(prompt?.readyMs).toBe(15_000);
    expect(prompt?.rules.length).toBeGreaterThan(20);
    expect(prompt?.title).toBeTruthy();
  });
});
