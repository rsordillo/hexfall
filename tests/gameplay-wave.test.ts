import { describe, expect, it } from 'vitest';
import { compareGuess, shuffleDeck } from '../server/src/game/cardHigherLower.ts';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { DUEL_ACCEPT_MS, TAP_TO_START_MS } from '../shared/gameRules.ts';
import { TIC_TAC_TOE_TURN_MS } from '../server/src/game/ticTacToe.ts';
import { CONNECT_FOUR_TURN_MS } from '../server/src/game/connectFour.ts';
import { RPS_MAX_ROUNDS, RPS_THROW_MS } from '../server/src/game/rps.ts';
import { createRng } from '../server/src/game/rng.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { castPresentationMs, fallenPresentationMs, FALLEN_RECAP_MS, tributeFits } from '../shared/presentation.ts';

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

function pacedRoom(seed: number, playerCount = 3) {
  const room = new GameRoom({ roomCode: 'PACE', seed, presentationPacing: true });
  const names = ['Alex', 'Blair', 'Casey', 'Drew'];
  for (let i = 0; i < playerCount; i++) {
    const player = room.addPlayer(names[i]!, { type: 'emoji', value: '🦊' }, '19-35');
    room.completeOnboarding(player.id);
  }
  room.startGame(1000);
  room.expirePhase(8000);
  readyAll(room, 8100);
  return room;
}

function forcePacedBrawl(kind: MiniGameKind) {
  for (let seed = 10; seed < 180; seed++) {
    const room = pacedRoom(seed);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room, 8200);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== kind);
    skipSolos(room, 8300);
    resolveEncountersPeacefully(room, 8400);
    const game = room.miniGames.find((item) => item.kind === kind);
    if (game) return { room, game };
  }
  throw new Error(`Could not roll paced ${kind}`);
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
  it('never selects quiz rounds in duel or Brawl pools', () => {
    for (const pool of [DUEL_MINI_GAME_KINDS, BRAWL_MINI_GAME_KINDS]) {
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

  it('scores a Higher or Lower flip for every player and treats a matching rank as a push', () => {
    const deck = shuffleDeck(createRng(4));
    expect(deck).toHaveLength(52);
    expect(compareGuess({ rank: 10, suit: 'hearts' }, { rank: 10, suit: 'spades' }, 'higher')).toBe('push');
    expect(compareGuess({ rank: 14, suit: 'clubs' }, { rank: 13, suit: 'clubs' }, 'higher')).toBe('lose');
    const { room, game } = forceBrawl('card_higher_lower');
    const state = game.cardHigherLower!;
    const next = state.deck[0]!;
    const right = next.rank === state.face.rank ? 'higher' : next.rank > state.face.rank ? 'higher' : 'lower';
    const wrong = right === 'higher' ? 'lower' : 'higher';
    room.submitMinigame(game.playerIds[0]!, { gameId: game.id, cardGuess: right }, game.playStartsAt + 20);
    room.submitMinigame(game.playerIds[1]!, { gameId: game.id, cardGuess: wrong }, game.playStartsAt + 40);
    room.submitMinigame(game.playerIds[2]!, { gameId: game.id, cardGuess: right }, game.playStartsAt + 60);
    expect(game.cardHigherLower!.phase).toBe('reveal');
    if (next.rank === state.face.rank) {
      expect(game.cardHigherLower!.scores[game.playerIds[0]!]).toBe(1);
      expect(game.cardHigherLower!.scores[game.playerIds[1]!]).toBe(1);
    } else {
      expect(game.cardHigherLower!.scores[game.playerIds[0]!]).toBe(1);
      expect(game.cardHigherLower!.scores[game.playerIds[1]!]).toBe(0);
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

  it('declines a cross-hex duel and leaves skipped Mystery Games unplayed', () => {
    const room = loneTrio(45);
    const [a, b, c] = room.players;
    room.requestDuel(a!.id, b!.id);
    room.respondDuel(b!.id, false);
    try { room.skipDuelRequest(b!.id); } catch { /* declined already skipped challenger */ }
    try { room.skipDuelRequest(c!.id); } catch { /* optional */ }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(20_000);
    expect(room.miniGames.filter((game) => game.mode === 'solo')).toHaveLength(0);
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

  it('times out a Higher or Lower flip before accepting a late guess', () => {
    const { room, game } = forceBrawl('card_higher_lower');
    const first = game.playerIds[0]!;
    expect(() => room.submitMinigame(first, { gameId: game.id, cardGuess: 'higher' }, game.cardHigherLower!.flipEndsAt!)).toThrow(/Time is up/);
    expect(game.cardHigherLower!.phase).toBe('reveal');
    expect(game.cardHigherLower!.lastResults[first]).toBe('miss');
  });

  it('starts Higher or Lower with every contestant on the same face card', () => {
    const { game } = forceBrawl('card_higher_lower');
    expect(game.cardHigherLower!.phase).toBe('answer');
    expect(game.cardHigherLower!.flipCount).toBe(5);
    expect(game.cardHigherLower!.face.rank).toBeGreaterThanOrEqual(2);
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
    if (game.quickDraw) expect(game.quickDraw.goAt).toBeGreaterThanOrEqual(game.readyEndsAt);
    if (game.rps) expect(game.rps.endsAt).toBeGreaterThanOrEqual(game.readyEndsAt);
    room.tick(game.startedAt + 1000);
    expect(game.quickDraw?.winnerId ?? null).toBeNull();
    expect(game.rps?.revealed ?? false).toBe(false);
  });

  it('gives every live game an 18s Tap to Start window and longer turn timers', () => {
    expect(TAP_TO_START_MS).toBe(18_000);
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
    expect(game.readyMs).toBe(18_000);
    const prompt = room.syncFor(room.players[0]!.id, false).private?.prompt.miniGame;
    expect(prompt?.readyMs).toBe(18_000);
    expect(prompt?.rules.length).toBeGreaterThan(20);
    expect(prompt?.title).toBeTruthy();
  });

  it('keeps a late duel challenge open for the advertised accept window', () => {
    const room = loneTrio(51);
    const [a, b] = room.players;
    const originalEnd = room.phaseEndsAt!;
    const late = originalEnd - 1000;
    room.requestDuel(a!.id, b!.id, late);
    expect(room.phaseEndsAt).toBeGreaterThanOrEqual(late + DUEL_ACCEPT_MS);
    room.tick(originalEnd + 50);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    room.respondDuel(b!.id, true, originalEnd + 100);
    expect(room.pendingDuels[0]?.status).toBe('accepted');
  });

  it('cancels an outgoing duel challenge when the challenger skips', () => {
    const room = loneTrio(52);
    const [a, b] = room.players;
    room.requestDuel(a!.id, b!.id);
    room.skipDuelRequest(a!.id);
    expect(room.pendingDuels[0]?.status).toBe('declined');
    expect(() => room.respondDuel(b!.id, true)).toThrow(/No duel challenge/);
    try { room.skipDuelRequest(b!.id); } catch { /* optional */ }
    try { room.skipDuelRequest(room.players[2]!.id); } catch { /* optional */ }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(20_000);
    expect(room.miniGames.find((game) => game.mode === '1v1')).toBeUndefined();
  });

  it('rejects skipping after a duel is already accepted', () => {
    const room = loneTrio(53);
    const [a, b] = room.players;
    room.requestDuel(a!.id, b!.id);
    room.respondDuel(b!.id, true);
    expect(() => room.skipDuelRequest(a!.id)).toThrow(/already in a duel/);
    expect(() => room.skipDuelRequest(b!.id)).toThrow(/already in a duel/);
  });

  it('initializes timed play only once after an automatic start', () => {
    const { room, game } = forcePacedBrawl('hot_potato');
    room.tick(game.readyEndsAt);
    expect(game.playStarted).toBe(true);
    const holder = game.hotPotato!.holderId;
    const other = game.playerIds.find((id) => id !== holder)!;
    room.submitMinigame(holder, { gameId: game.id, hotPotatoPass: other }, game.playStartsAt + 10);
    const passedAt = game.hotPotato!.lastPassAt;
    room.tick(game.playStartsAt + 40);
    expect(game.hotPotato!.lastPassAt).toBe(passedAt);
    expect(game.hotPotato!.holderId).toBe(other);
  });

  it('lets Hex Tap bots play from the shared start after a long ready wait', () => {
    const { room, game } = forcePacedBrawl('hex_tap');
    const bot = room.players.find((player) => game.playerIds.includes(player.id))!;
    bot.isBot = true;
    room.tick(game.readyEndsAt);
    room.tick(game.playStartsAt + 80);
    expect(game.submitted[bot.id]).toBeFalsy();
  });

  it('keeps the RPS phase open through readiness and every throw/reveal cycle', () => {
    for (let seed = 10; seed < 180; seed++) {
      const room = pacedRoom(seed, 2);
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 0, 0);
      stayAll(room, 8200);
      room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((item) => item !== 'rps');
      skipSolos(room, 8300);
      room.submitEncounter(room.players[0]!.id, 'fight', 8350);
      room.submitEncounter(room.players[1]!.id, 'fight', 8350);
      if (room.phase === 'ENCOUNTER_DECISION') resolveEncountersPeacefully(room, 8400);
      const game = room.miniGames.find((item) => item.kind === 'rps');
      if (!game) continue;
      const needed = game.startedAt + game.readyMs + (RPS_THROW_MS + 1600) * RPS_MAX_ROUNDS;
      expect(room.phaseEndsAt).toBeGreaterThanOrEqual(needed);
      return;
    }
    throw new Error('Could not roll paced rps');
  });

  it('holds the cast intro one slide per player until the host skips it', () => {
    const room = new GameRoom({ roomCode: 'CAST', seed: 3, presentationPacing: true });
    for (const name of ['Alex', 'Blair', 'Casey', 'Drew']) {
      const player = room.addPlayer(name, { type: 'emoji', value: '🦊' }, '19-35');
      room.completeOnboarding(player.id);
    }
    room.startGame(1000);
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.phaseEndsAt).toBeGreaterThanOrEqual(1000 + castPresentationMs(4));
    readyAll(room, 2000);
    expect(room.phase).toBe('ROLE_REVEAL');
    room.skipPresentation(2100);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('restores the normal ready timer when the intro is skipped early', () => {
    const room = new GameRoom({ roomCode: 'SKIP', seed: 3, presentationPacing: true });
    for (const name of ['Alex', 'Blair', 'Casey']) {
      const player = room.addPlayer(name, { type: 'emoji', value: '🦊' }, '19-35');
      room.completeOnboarding(player.id);
    }
    room.startGame(1000);
    room.skipPresentation(1500);
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.phaseEndsAt).toBeLessThanOrEqual(1000 + 12_000);
    expect(room.phaseEndsAt).toBeGreaterThan(1500);
  });

  it('still plays the tribute when the first wash-up sync arrives a little late', () => {
    const start = 10_000;
    const endsAt = start + fallenPresentationMs(2) + FALLEN_RECAP_MS + 200;
    expect(tributeFits(endsAt, start + 600, 2)).toBe(true);
    expect(tributeFits(Date.now() + 5500, Date.now(), 1)).toBe(false);
    expect(tributeFits(null, start, 3)).toBe(true);
  });
});
