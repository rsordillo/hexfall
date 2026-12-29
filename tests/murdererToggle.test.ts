import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { createHexpulsionServer } from '../server/src/server.ts';
import type { StateSyncPayload } from '../shared/types.ts';
import { makeRoom, playPeacefulRound, readyAll } from './helpers.ts';

const emoji = (value: string) => ({ type: 'emoji' as const, value });

function lobbyRoom(playerCount = 4, seed = 11): GameRoom {
  const room = new GameRoom({ roomCode: 'MURD', seed, timerScale: 1, presentationPacing: false });
  const names = ['Alex', 'Blair', 'Casey', 'Drew', 'Eden', 'Fran'];
  const faces = ['🦊', '🐻', '🐼', '🦁', '🐸', '🐵'];
  for (let i = 0; i < playerCount; i++) {
    const player = room.addPlayer(names[i]!, emoji(faces[i]!), '19-35');
    room.completeOnboarding(player.id);
  }
  return room;
}

function playUntilOver(room: GameRoom, maxRounds = 40): void {
  for (let i = 0; i < maxRounds && room.phase !== 'GAME_OVER'; i++) {
    playPeacefulRound(room);
  }
}

describe('Murderer lobby toggle', () => {
  it('defaults Murderer to on and assigns one Murderer with 4 players', () => {
    const room = lobbyRoom();
    expect(room.includeMurderer).toBe(true);
    expect(room.toPublicState().includeMurderer).toBe(true);
    room.startGame(1_000);
    expect(room.players.filter((player) => player.role === 'MURDERER')).toHaveLength(1);
    expect(room.toPublicState().hasMurderer).toBe(true);
  });

  it('lets the host turn Murderer on and off in the lobby', () => {
    const room = lobbyRoom();
    room.setIncludeMurderer(false);
    expect(room.includeMurderer).toBe(false);
    expect(room.toPublicState().includeMurderer).toBe(false);
    room.setIncludeMurderer(true);
    expect(room.toPublicState().includeMurderer).toBe(true);
  });

  it('rejects Murderer changes after the match starts and restores the setting from a snapshot', () => {
    const room = lobbyRoom();
    room.setIncludeMurderer(false);
    const restored = GameRoom.fromSnapshot(room.toSnapshot(), 1);
    expect(restored.includeMurderer).toBe(false);
    expect(restored.toPublicState().includeMurderer).toBe(false);
    room.startGame(1_000);
    expect(() => room.setIncludeMurderer(true)).toThrow(/lobby/);
    expect(room.includeMurderer).toBe(false);
  });

  it('keeps Murderer on when an older snapshot has no host toggle field', () => {
    const room = lobbyRoom();
    const snap = room.toSnapshot();
    delete snap.includeMurderer;
    const restored = GameRoom.fromSnapshot(snap, 1);
    expect(restored.includeMurderer).toBe(true);
  });

  it('assigns zero Murderers when the host turns Murderer off and still finishes as last standing', () => {
    const room = lobbyRoom(5, 21);
    room.setIncludeMurderer(false);
    room.startGame(1_000);
    expect(room.players.every((player) => player.role === 'SURVIVOR')).toBe(true);
    expect(room.murdererId).toBeNull();
    expect(room.toPublicState().hasMurderer).toBe(false);
    expect(room.syncFor(room.players[0]!.id, false).private?.prompt.message ?? '').toMatch(/no Murderer/);
    expect(room.syncFor(room.players[0]!.id, false).private?.prompt.message ?? '').not.toMatch(/secret Murderer/);
    readyAll(room);
    const survivor = room.players[0]!;
    expect(room.syncFor(survivor.id, false).private?.prompt.canAccuse).toBeFalsy();
    expect(() => room.accuse(survivor.id, room.players[1]!.id)).toThrow(/no Murderer/);
    expect(() => room.submitPoison(survivor.id, room.players[1]!.id)).toThrow(/Murderer|Encounters/);
    playUntilOver(room);
    expect(room.phase).toBe('GAME_OVER');
    expect(room.winnerId).toBeTruthy();
    expect(room.living().length).toBeLessThanOrEqual(1);
    expect(room.toPublicState().murdererReveal).toBeNull();
    expect(room.toPublicState().murdererReveals).toEqual([]);
    expect(room.damageFeed.some((event) => event.kind === 'murder' || event.kind === 'poison')).toBe(false);
  });
});

describe('Murderer lobby sockets', () => {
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

  it('broadcasts the host Murderer toggle and rejects players and mid-game changes', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    expect(created.ok).toBe(true);
    expect(server.rooms.get(created.roomCode!)?.toPublicState().includeMurderer).toBe(true);

    const turnedOff = waitForSync(host, (payload) => payload.public.includeMurderer === false, 'murderer off');
    host.emit('host:setIncludeMurderer', { roomCode: created.roomCode, hostToken: created.hostToken, includeMurderer: false });
    expect((await turnedOff).public.includeMurderer).toBe(false);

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
      const timer = setTimeout(() => reject(new Error('player Murderer toggle was not rejected')), 4000);
      player.on('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
    player.emit('host:setIncludeMurderer', { roomCode: created.roomCode, hostToken: created.hostToken, includeMurderer: true });
    expect(await playerRejected).toMatch(/Host only/);
    expect(server.rooms.get(created.roomCode!)?.includeMurderer).toBe(false);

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
    expect(server.rooms.get(created.roomCode!)?.toPublicState().hasMurderer).toBe(false);

    const midGameRejected = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('mid-game Murderer toggle was not rejected')), 4000);
      host.on('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
    host.emit('host:setIncludeMurderer', { roomCode: created.roomCode, hostToken: created.hostToken, includeMurderer: true });
    expect(await midGameRejected).toMatch(/lobby/);
    expect(server.rooms.get(created.roomCode!)?.includeMurderer).toBe(false);
  });
});
