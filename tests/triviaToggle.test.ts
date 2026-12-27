import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import {
  BRAWL_MINI_GAME_KINDS,
  brawlMiniGameKinds,
  DUEL_MINI_GAME_KINDS,
  duelMiniGameKinds,
  SOLO_MINI_GAME_KINDS,
  soloMiniGameKinds,
} from '../server/src/game/miniGameRotation.ts';
import { createHexfallServer } from '../server/src/server.ts';
import type { MiniGameKind, StateSyncPayload } from '../shared/types.ts';
import { readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

const emoji = (value: string) => ({ type: 'emoji' as const, value });

function lobbyRoom(playerCount = 2, seed = 11): GameRoom {
  const room = new GameRoom({ roomCode: 'TRIV', seed, timerScale: 1, presentationPacing: false });
  const names = ['Alex', 'Blair', 'Casey', 'Drew'];
  const faces = ['🦊', '🐻', '🐼', '🦁'];
  for (let i = 0; i < playerCount; i++) {
    const player = room.addPlayer(names[i]!, emoji(faces[i]!), '19-35');
    room.completeOnboarding(player.id);
  }
  return room;
}

function startedRoom(playerCount: number, seed: number, includeTrivia: boolean): GameRoom {
  const room = lobbyRoom(playerCount, seed);
  if (includeTrivia) room.setIncludeTrivia(true);
  room.startGame(1_000);
  for (const hex of room.map) {
    hex.tile = 'wood';
    hex.revealed = true;
  }
  readyAll(room);
  return room;
}

function forceTrivia(mode: 'solo' | '1v1' | 'brawl') {
  for (let seed = 20; seed < 220; seed++) {
    const count = mode === '1v1' ? 2 : 3;
    const room = startedRoom(count, seed, true);
    if (mode === 'solo') {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 1, 0);
      room.placePlayer(room.players[2]!.id, -1, 0);
      stayAll(room);
      room.recentSoloKinds[room.players[0]!.id] = soloMiniGameKinds(true).filter((kind) => kind !== 'trivia');
      room.players[0]!.mysteryKind = 'trivia';
      room.submitMystery(room.players[0]!.id, 'play');
      skipSolos(room);
      resolveEncountersPeacefully(room);
    } else if (mode === 'brawl') {
      for (const player of room.players) room.placePlayer(player.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = brawlMiniGameKinds(true).filter((kind) => kind !== 'trivia');
      skipSolos(room);
      resolveEncountersPeacefully(room);
    } else {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = duelMiniGameKinds(true).filter((kind) => kind !== 'trivia');
      skipSolos(room);
      room.submitEncounter(room.players[0]!.id, 'fight');
      room.submitEncounter(room.players[1]!.id, 'fight');
      if (room.phase === 'ENCOUNTER_DECISION') {
        try { room.skipPoison(room.murdererId!); } catch { /* optional */ }
        if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
      }
    }
    const game = room.miniGames.find((item) => item.kind === 'trivia');
    if (game) return { room, game };
  }
  throw new Error(`Could not roll trivia ${mode}`);
}

function answerTrivia(room: GameRoom, playerId: string, gameId: string, correct: boolean, now: number): void {
  const game = room.miniGames.find((item) => item.id === gameId)!;
  for (let i = 0; i < 2; i++) {
    const progress = game.triviaProgress[playerId] ?? 0;
    const view = game.triviaViews[playerId]![progress]!;
    const triviaIndex = correct ? view.answer : (view.answer + 1) % view.options.length;
    room.submitMinigame(playerId, { gameId, triviaIndex, elapsedMs: correct ? 400 : 900 }, now + i);
  }
}

describe('trivia lobby toggle', () => {
  it('defaults includeTrivia to false and keeps Trivia out of every live pool', () => {
    const room = lobbyRoom();
    expect(room.includeTrivia).toBe(false);
    expect(room.toPublicState().includeTrivia).toBe(false);
    expect(SOLO_MINI_GAME_KINDS).not.toContain('trivia');
    expect(DUEL_MINI_GAME_KINDS).not.toContain('trivia');
    expect(BRAWL_MINI_GAME_KINDS).not.toContain('trivia');
    expect(soloMiniGameKinds(false)).not.toContain('trivia');
    expect(duelMiniGameKinds(false)).not.toContain('trivia');
    expect(brawlMiniGameKinds(false)).not.toContain('trivia');
  });

  it('lets the host turn Trivia on and off in the lobby', () => {
    const room = lobbyRoom();
    room.setIncludeTrivia(true);
    expect(room.includeTrivia).toBe(true);
    expect(room.toPublicState().includeTrivia).toBe(true);
    expect(soloMiniGameKinds(true)).toContain('trivia');
    expect(duelMiniGameKinds(true)).toContain('trivia');
    expect(brawlMiniGameKinds(true)).toContain('trivia');
    room.setIncludeTrivia(false);
    expect(room.toPublicState().includeTrivia).toBe(false);
  });

  it('rejects Trivia changes after the match starts and restores the setting from a snapshot', () => {
    const room = lobbyRoom();
    room.setIncludeTrivia(true);
    const restored = GameRoom.fromSnapshot(room.toSnapshot(), 1);
    expect(restored.includeTrivia).toBe(true);
    room.startGame(1_000);
    expect(() => room.setIncludeTrivia(false)).toThrow(/lobby/);
    expect(room.includeTrivia).toBe(true);
  });

  it('never picks Trivia for Mystery, Duel, or Brawl while the toggle is off', () => {
    const kinds: MiniGameKind[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const mystery = startedRoom(3, seed, false);
      mystery.placePlayer(mystery.players[0]!.id, 0, 0);
      mystery.placePlayer(mystery.players[1]!.id, 1, 0);
      mystery.placePlayer(mystery.players[2]!.id, -1, 0);
      stayAll(mystery);
      if (mystery.players[0]!.mysteryOffered) mystery.submitMystery(mystery.players[0]!.id, 'play');
      skipSolos(mystery);
      resolveEncountersPeacefully(mystery);
      kinds.push(...mystery.miniGames.map((game) => game.kind));

      const duel = startedRoom(2, seed + 80, false);
      duel.placePlayer(duel.players[0]!.id, 0, 0);
      duel.placePlayer(duel.players[1]!.id, 0, 0);
      stayAll(duel);
      skipSolos(duel);
      duel.submitEncounter(duel.players[0]!.id, 'fight');
      duel.submitEncounter(duel.players[1]!.id, 'fight');
      resolveEncountersPeacefully(duel);
      kinds.push(...duel.miniGames.map((game) => game.kind));

      const brawl = startedRoom(3, seed + 160, false);
      for (const player of brawl.players) brawl.placePlayer(player.id, 0, 0);
      stayAll(brawl);
      skipSolos(brawl);
      resolveEncountersPeacefully(brawl);
      kinds.push(...brawl.miniGames.map((game) => game.kind));
    }
    expect(kinds.length).toBeGreaterThan(40);
    expect(kinds).not.toContain('trivia');
  });
});

describe('trivia play when enabled', () => {
  it('starts a Mystery Trivia game and lets a human answer both questions', () => {
    const { room, game } = forceTrivia('solo');
    const solo = room.players.find((player) => game.playerIds.includes(player.id))!;
    expect(game.mode).toBe('solo');
    expect(game.triviaQuestions).toHaveLength(2);
    const prompt = room.syncFor(solo.id, false).private?.prompt.miniGame;
    expect(prompt?.kind).toBe('trivia');
    expect(prompt?.trivia?.questionCount).toBe(2);
    expect(prompt?.trivia?.options).toHaveLength(4);
    answerTrivia(room, solo.id, game.id, true, game.playStartsAt + 20);
    expect(game.submitted[solo.id]).toBe(true);
    expect(game.triviaCorrect[solo.id]).toBe(2);
    room.expirePhase(game.playStartsAt + 25_000);
    expect(solo.mysteryOutcome).toBe('win');
  });

  it('scores a human Trivia duel and reports the winner on the wash-up', () => {
    const { room, game } = forceTrivia('1v1');
    expect(game.mode).toBe('1v1');
    const [winner, loser] = game.playerIds;
    answerTrivia(room, winner!, game.id, true, game.playStartsAt + 20);
    answerTrivia(room, loser!, game.id, false, game.playStartsAt + 40);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(game.playStartsAt + 25_000);
    const washup = room.toPublicState().roundWashup;
    expect(washup?.contests[0]?.kind).toBe('trivia');
    expect(washup?.contests[0]?.answers).toHaveLength(2);
    expect(washup?.contests[0]?.players.find((row) => row.id === winner)?.outcome).toBe('winner');
    expect(washup?.contests[0]?.players.find((row) => row.id === loser)?.outcome).toBe('loser');
    expect(washup?.contests[0]?.players.find((row) => row.id === winner)?.score).toMatch(/2\/2 correct/);
  });

  it('lets bots answer Trivia in a Brawl and resolve the contest', () => {
    const { room, game } = forceTrivia('brawl');
    expect(game.mode).toBe('brawl');
    for (const player of room.players) player.isBot = true;
    for (let step = 0; step < 12; step++) {
      room.actBots(game.playStartsAt + 50 + step * 30);
    }
    expect(game.playerIds.every((id) => game.submitted[id])).toBe(true);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(game.playStartsAt + 25_000);
    const washup = room.toPublicState().roundWashup;
    expect(washup?.contests[0]?.kind).toBe('trivia');
    expect(washup?.contests[0]?.players.every((row) => row.score)).toBe(true);
  });
});

describe('trivia lobby sockets', () => {
  let closeServer: (() => Promise<void>) | null = null;
  const sockets: Socket[] = [];

  afterEach(async () => {
    for (const socket of sockets) socket.close();
    sockets.length = 0;
    if (closeServer) await closeServer();
    closeServer = null;
  });

  function connect(port: number): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const socket = io(`http://127.0.0.1:${port}`, { transports: ['websocket'], forceNew: true });
      const timer = setTimeout(() => reject(new Error('socket connect timeout')), 4000);
      socket.on('connect', () => {
        clearTimeout(timer);
        resolve(socket);
      });
      socket.on('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
  }

  function emitAck<T>(socket: Socket, event: string, payload: unknown): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${event} ack timeout`)), 4000);
      socket.emit(event, payload, (ack: T) => {
        clearTimeout(timer);
        resolve(ack);
      });
    });
  }

  function waitForSync(socket: Socket, pred: (payload: StateSyncPayload) => boolean, label: string): Promise<StateSyncPayload> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        socket.off('state:sync', onSync);
        reject(new Error(`timed out waiting for ${label}`));
      }, 6000);
      const onSync = (payload: StateSyncPayload) => {
        if (!pred(payload)) return;
        clearTimeout(timer);
        socket.off('state:sync', onSync);
        resolve(payload);
      };
      socket.on('state:sync', onSync);
    });
  }

  it('broadcasts the host Trivia toggle and rejects players and mid-game changes', async () => {
    const server = createHexfallServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    expect(created.ok).toBe(true);

    expect(server.rooms.get(created.roomCode!)?.toPublicState().includeTrivia).toBe(false);

    const turnedOn = waitForSync(host, (payload) => payload.public.includeTrivia === true, 'trivia on');
    host.emit('host:setIncludeTrivia', { roomCode: created.roomCode, hostToken: created.hostToken, includeTrivia: true });
    expect((await turnedOn).public.includeTrivia).toBe(true);

    const player = await connect(port);
    sockets.push(player);
    const joined = await emitAck<{ ok: boolean; playerToken?: string }>(player, 'player:join', {
      roomCode: created.roomCode,
      name: 'Alex',
      avatar: emoji('🦊'),
      ageBracket: '19-35',
    });
    expect(joined.ok).toBe(true);

    const playerRejected = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('player trivia toggle was not rejected')), 4000);
      player.on('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
    player.emit('host:setIncludeTrivia', { roomCode: created.roomCode, hostToken: created.hostToken, includeTrivia: false });
    expect(await playerRejected).toMatch(/Host only/);
    expect(server.rooms.get(created.roomCode!)?.includeTrivia).toBe(true);

    const second = await connect(port);
    sockets.push(second);
    await emitAck(second, 'player:join', {
      roomCode: created.roomCode,
      name: 'Blair',
      avatar: emoji('🐻'),
      ageBracket: '19-35',
    });
    player.emit('player:onboarded');
    second.emit('player:onboarded');

    const started = waitForSync(host, (payload) => payload.public.phase === 'ROLE_REVEAL', 'match start');
    host.emit('host:start', { roomCode: created.roomCode, hostToken: created.hostToken });
    await started;

    const midGameRejected = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('mid-game trivia toggle was not rejected')), 4000);
      host.on('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
    host.emit('host:setIncludeTrivia', { roomCode: created.roomCode, hostToken: created.hostToken, includeTrivia: false });
    expect(await midGameRejected).toMatch(/lobby/);
    expect(server.rooms.get(created.roomCode!)?.includeTrivia).toBe(true);
  });
});
