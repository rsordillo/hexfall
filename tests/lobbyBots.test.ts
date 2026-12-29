import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { GameRoom, MAX_PLAYERS } from '../server/src/game/stateMachine.ts';
import { createHexpulsionServer } from '../server/src/server.ts';
import type { StateSyncPayload } from '../shared/types.ts';

const emoji = (value: string) => ({ type: 'emoji' as const, value });

function lobbyRoom(humans = 0): GameRoom {
  const room = new GameRoom({ roomCode: 'BOTS', seed: 7, timerScale: 1 });
  const names = ['Alex', 'Blair', 'Casey', 'Drew', 'Eden'];
  const faces = ['🦊', '🐻', '🐼', '🦁', '🐸'];
  for (let i = 0; i < humans; i++) {
    room.addPlayer(names[i]!, emoji(faces[i]!), '19-35');
  }
  return room;
}

describe('lobby bot count', () => {
  it('sets, increases, and decreases the exact number of bots', () => {
    const room = lobbyRoom(1);
    room.setBotCount(3);
    expect(room.botCount()).toBe(3);
    expect(room.humanCount()).toBe(1);
    expect(room.players).toHaveLength(4);
    expect(room.toPublicState().botCount).toBe(3);
    expect(room.toPublicState().playerCount).toBe(4);

    room.setBotCount(5);
    expect(room.botCount()).toBe(5);
    expect(room.players.filter((p) => p.isBot).map((p) => p.name)).toEqual(['Ash', 'Bee', 'Cal', 'Dot', 'Eli']);

    room.setBotCount(2);
    expect(room.botCount()).toBe(2);
    expect(room.humanCount()).toBe(1);
    expect(room.players.map((p) => p.name)).toEqual(['Alex', 'Ash', 'Bee']);
  });

  it('caps bots at remaining seats and never removes human players', () => {
    const room = lobbyRoom(3);
    room.setBotCount(MAX_PLAYERS);
    expect(room.players).toHaveLength(MAX_PLAYERS);
    expect(room.humanCount()).toBe(3);
    expect(room.botCount()).toBe(MAX_PLAYERS - 3);

    room.setBotCount(0);
    expect(room.botCount()).toBe(0);
    expect(room.humanCount()).toBe(3);
    expect(room.players.every((p) => !p.isBot)).toBe(true);
  });

  it('rejects invalid counts and bot changes after the match starts', () => {
    const room = lobbyRoom(1);
    expect(() => room.setBotCount(-1)).toThrow(/whole number/);
    expect(() => room.setBotCount(1.5)).toThrow(/whole number/);
    room.setBotCount(1);
    room.completeOnboarding(room.players[0]!.id);
    room.startGame();
    expect(() => room.setBotCount(2)).toThrow(/lobby/);
  });

  it('lets a joining human replace a bot when the room is full', () => {
    const room = lobbyRoom(1);
    room.setBotCount(MAX_PLAYERS);
    expect(room.players).toHaveLength(MAX_PLAYERS);
    expect(room.botCount()).toBe(MAX_PLAYERS - 1);

    const joiner = room.addPlayer('Blair', emoji('🐻'), '19-35');
    expect(joiner.isBot).toBe(false);
    expect(room.players).toHaveLength(MAX_PLAYERS);
    expect(room.humanCount()).toBe(2);
    expect(room.botCount()).toBe(MAX_PLAYERS - 2);
    expect(room.players.some((p) => p.name === 'Blair')).toBe(true);
  });

  it('does not remove a bot when a full-room join is rejected', () => {
    const room = lobbyRoom(1);
    room.setBotCount(MAX_PLAYERS);
    const before = room.players.map((p) => p.id);
    expect(() => room.addPlayer('   ', emoji('🐻'), '19-35')).toThrow(/Name required/);
    expect(() => room.addPlayer('Blair', { type: 'emoji', value: '' }, '19-35')).toThrow(/Invalid avatar/);
    expect(room.players.map((p) => p.id)).toEqual(before);
    expect(room.botCount()).toBe(MAX_PLAYERS - 1);
  });

  it('keeps bots when a human joins an open seat, and refuses a join when every seat is human', () => {
    const room = lobbyRoom(1);
    room.setBotCount(2);
    room.addPlayer('Blair', emoji('🐻'), '19-35');
    expect(room.humanCount()).toBe(2);
    expect(room.botCount()).toBe(2);

    const full = lobbyRoom(0);
    for (let i = 0; i < MAX_PLAYERS; i++) {
      full.addPlayer(`P${i + 1}`, emoji('🦊'), '19-35');
    }
    expect(() => full.addPlayer('Late', emoji('🐻'), '19-35')).toThrow(/Room is full/);
    expect(full.humanCount()).toBe(MAX_PLAYERS);
  });

  it('still fills toward six seats for the legacy fill action', () => {
    const room = lobbyRoom(1);
    room.completeOnboarding(room.players[0]!.id);
    room.fillBots(6);
    expect(room.players.length).toBeGreaterThanOrEqual(5);
    expect(room.botCount()).toBeGreaterThanOrEqual(4);
    room.startGame();
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.startingPlayerCount).toBe(room.players.length);
  });

  it('starts with the combined human and bot count', () => {
    const room = lobbyRoom(1);
    room.completeOnboarding(room.players[0]!.id);
    room.setBotCount(1);
    expect(room.toPublicState().playerCount).toBe(2);
    expect(room.toPublicState().minPlayers).toBe(2);
    room.startGame();
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.startingPlayerCount).toBe(2);
  });

  it('does not start the match when bots are added in the lobby', () => {
    const now = 10_000;
    const room = new GameRoom({ roomCode: 'BOTS', seed: 7, timerScale: 1, now });
    room.setBotCount(2);
    expect(room.phase).toBe('LOBBY');
    expect(room.players.every((player) => player.isBot && !player.ready)).toBe(true);

    room.tick(now + 200);
    expect(room.phase).toBe('LOBBY');
    room.tick(now + 1_500);
    expect(room.phase).toBe('LOBBY');
    expect(room.botCount()).toBe(2);
    expect(room.players.every((player) => !player.ready)).toBe(true);

    room.setBotCount(6);
    room.tick(now + 3_000);
    expect(room.phase).toBe('LOBBY');
    expect(room.botCount()).toBe(6);

    room.startGame(now + 3_100);
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.startingPlayerCount).toBe(6);
  });

  it('does not start a mixed lobby just because a bot joins a ready human', () => {
    const now = 10_000;
    const room = new GameRoom({ roomCode: 'BOTS', seed: 7, timerScale: 1, now });
    const alex = room.addPlayer('Alex', emoji('🦊'), '19-35', now);
    room.completeOnboarding(alex.id, now);
    room.markReady(alex.id, now);
    room.setBotCount(3);
    room.tick(now + 1_500);
    expect(room.phase).toBe('LOBBY');
    expect(alex.ready).toBe(true);
    expect(room.players.filter((player) => player.isBot).every((player) => !player.ready)).toBe(true);

    room.startGame(now + 1_600);
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.startingPlayerCount).toBe(4);
  });
});

describe('lobby bot count sockets', () => {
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

  it('lets the host set bot count over the socket and updates player totals', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    expect(created.ok).toBe(true);

    const threeBots = waitForSync(host, (payload) => payload.public.botCount === 3, 'three bots');
    host.emit('host:setBotCount', { roomCode: created.roomCode, hostToken: created.hostToken, count: 3 });
    const filled = await threeBots;
    expect(filled.public.playerCount).toBe(3);
    expect(filled.public.humanCount).toBe(0);
    expect(filled.public.players.every((player) => player.isBot)).toBe(true);

    const oneBot = waitForSync(host, (payload) => payload.public.botCount === 1, 'one bot');
    host.emit('host:setBotCount', { roomCode: created.roomCode, hostToken: created.hostToken, count: 1 });
    const trimmed = await oneBot;
    expect(trimmed.public.playerCount).toBe(1);

    const rapid = waitForSync(host, (payload) => payload.public.botCount === 3, 'rapid bot counts');
    host.emit('host:setBotCount', { roomCode: created.roomCode, hostToken: created.hostToken, count: 2 });
    host.emit('host:setBotCount', { roomCode: created.roomCode, hostToken: created.hostToken, count: 3 });
    const afterRapid = await rapid;
    expect(afterRapid.public.botCount).toBe(3);

    const legacyFill = waitForSync(host, (payload) => payload.public.playerCount >= 5, 'legacy fill');
    host.emit('host:fillBots', { roomCode: created.roomCode, hostToken: created.hostToken });
    const legacy = await legacyFill;
    expect(legacy.public.botCount).toBeGreaterThanOrEqual(4);
  });

  it('keeps the lobby open after the host adds bots, then starts when the host asks', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    expect(created.ok).toBe(true);

    const twoBots = waitForSync(host, (payload) => payload.public.botCount === 2, 'two bots');
    host.emit('host:setBotCount', { roomCode: created.roomCode, hostToken: created.hostToken, count: 2 });
    const filled = await twoBots;
    expect(filled.public.phase).toBe('LOBBY');
    expect(filled.public.playerCount).toBe(2);

    await new Promise((resolve) => setTimeout(resolve, 1600));
    const stillLobby = waitForSync(host, (payload) => payload.public.botCount === 2, 'lobby still open');
    host.emit('host:setBotCount', { roomCode: created.roomCode, hostToken: created.hostToken, count: 2 });
    const afterWait = await stillLobby;
    expect(afterWait.public.phase).toBe('LOBBY');
    expect(afterWait.public.players.every((player) => player.isBot && !player.ready)).toBe(true);

    const started = waitForSync(host, (payload) => payload.public.phase === 'ROLE_REVEAL', 'host start');
    host.emit('host:start', { roomCode: created.roomCode, hostToken: created.hostToken });
    const match = await started;
    expect(match.public.phase).toBe('ROLE_REVEAL');
    expect(match.public.playerCount).toBe(2);
  });
});
