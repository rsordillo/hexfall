import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { createHexpulsionServer } from '../server/src/server.ts';
import { hexTapBrawlMessage } from '../server/src/game/hexTap.ts';
import { FFA_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import type { StateSyncPayload } from '../shared/types.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';

type Client = Socket;

function connect(port: number): Promise<Client> {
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

function emitAck<T>(socket: Client, event: string, payload: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${event} ack timeout`)), 4000);
    socket.emit(event, payload, (ack: T) => {
      clearTimeout(timer);
      resolve(ack);
    });
  });
}

function waitForSync(socket: Client, pred: (payload: StateSyncPayload) => boolean, label: string): Promise<StateSyncPayload> {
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

function forceHexTapBrawl() {
  for (let seed = 40; seed < 220; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = FFA_MINI_GAME_KINDS.filter((item) => item !== 'hex_tap');
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(room.murdererId!); } catch { /* optional */ }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    }
    const game = room.miniGames.find((item) => item.kind === 'hex_tap');
    if (game) return { room, game };
  }
  throw new Error('Could not roll hex_tap brawl');
}

describe('audit bug fixes', () => {
  it('labels Brawl Hex Tap survivors, ties, and the unique lowest score', () => {
    expect(hexTapBrawlMessage({ a: 9, b: 5, c: 2 }, ['a', 'b', 'c'], 'a')).toBe('You won!');
    expect(hexTapBrawlMessage({ a: 9, b: 5, c: 2 }, ['a', 'b', 'c'], 'b')).toBe('Safe!');
    expect(hexTapBrawlMessage({ a: 9, b: 5, c: 2 }, ['a', 'b', 'c'], 'c')).toBe('You lose');
    expect(hexTapBrawlMessage({ a: 7, b: 7, c: 3 }, ['a', 'b', 'c'], 'a')).toBe('Tie');
    expect(hexTapBrawlMessage({ a: 7, b: 7, c: 3 }, ['a', 'b', 'c'], 'c')).toBe('You lose');
    expect(hexTapBrawlMessage({ a: 4, b: 4, c: 4 }, ['a', 'b', 'c'], 'b')).toBe('Tie');
  });

  it('shows Brawl Hex Tap phone results that match who actually loses a life', () => {
    const { room, game } = forceHexTapBrawl();
    const [top, mid, low] = game.playerIds;
    game.hexTap!.scores[top!] = 8;
    game.hexTap!.scores[mid!] = 4;
    game.hexTap!.scores[low!] = 1;
    for (const id of game.playerIds) {
      room.submitMinigame(id, { gameId: game.id, hexTapDone: true }, game.playStartsAt + 10_000);
    }
    expect(game.hexTap!.winnerId).toBe(top);
    expect(game.hexTap!.draw).toBe(false);
    expect(room.syncFor(top!, false).private?.prompt.miniGame?.hexTap?.resultMessage).toBe('You won!');
    expect(room.syncFor(mid!, false).private?.prompt.miniGame?.hexTap?.resultMessage).toBe('Safe!');
    expect(room.syncFor(low!, false).private?.prompt.miniGame?.hexTap?.resultMessage).toBe('You lose');
  });

  it('marks a Brawl Hex Tap top tie as a draw and does not tell middle players they lost', () => {
    const { room, game } = forceHexTapBrawl();
    const [a, b, c] = game.playerIds;
    game.hexTap!.scores[a!] = 6;
    game.hexTap!.scores[b!] = 6;
    game.hexTap!.scores[c!] = 2;
    for (const id of game.playerIds) {
      room.submitMinigame(id, { gameId: game.id, hexTapDone: true }, game.playStartsAt + 10_000);
    }
    expect(game.hexTap!.winnerId).toBeNull();
    expect(game.hexTap!.draw).toBe(true);
    expect(room.syncFor(a!, false).private?.prompt.miniGame?.hexTap?.resultMessage).toBe('Tie');
    expect(room.syncFor(b!, false).private?.prompt.miniGame?.hexTap?.resultMessage).toBe('Tie');
    expect(room.syncFor(c!, false).private?.prompt.miniGame?.hexTap?.resultMessage).toBe('You lose');
  });
});

describe('audit server safety', () => {
  let closeServer: (() => Promise<void>) | null = null;
  const sockets: Client[] = [];
  const snapshotPath = path.resolve(process.cwd(), 'data', 'hexpulsion-snapshot.json');

  afterEach(async () => {
    for (const socket of sockets) socket.close();
    sockets.length = 0;
    if (closeServer) await closeServer();
    closeServer = null;
  });

  async function start(options: Parameters<typeof createHexpulsionServer>[0] = { persist: false }) {
    const server = createHexpulsionServer({ persist: false, timerScale: 1, ...options });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;
    return { server, port };
  }

  it('kicks a lobby player, ends their session, and rejects the stale token', async () => {
    const { server, port } = await start();
    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    const roomCode = created.roomCode!;
    const hostToken = created.hostToken!;

    const alex = await connect(port);
    sockets.push(alex);
    const joinAck = await emitAck<{ ok: boolean; playerToken?: string; playerId?: string }>(alex, 'player:join', {
      roomCode,
      name: 'Alex',
      avatar: { type: 'emoji', value: '🦊' },
      ageBracket: '19-35',
    });
    expect(joinAck.ok).toBe(true);

    const kicked = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for kick')), 4000);
      alex.once('session:ended', (payload: { reason: string }) => {
        clearTimeout(timer);
        resolve(payload.reason);
      });
    });
    host.emit('host:kick', { roomCode, hostToken, playerId: joinAck.playerId });
    expect(await kicked).toBe('kicked');
    expect(server.rooms.get(roomCode)?.players.some((player) => player.id === joinAck.playerId)).toBe(false);

    const stale = await connect(port);
    sockets.push(stale);
    const rebound = await emitAck<{ ok: boolean; message?: string }>(stale, 'player:join', {
      roomCode,
      name: 'Player',
      avatar: { type: 'emoji', value: '🦊' },
      ageBracket: '19-35',
      playerToken: joinAck.playerToken,
    });
    expect(rebound.ok).toBe(false);
    expect(rebound.message).toBe('Session expired');
    expect(server.rooms.get(roomCode)?.players.map((player) => player.name)).toEqual([]);
  });

  it('serves photo avatars over HTTP and keeps them after a snapshot restore', async () => {
    fs.rmSync(snapshotPath, { force: true });
    const first = await start({ persist: true });
    const host = await connect(first.port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string }>(host, 'host:create', {});
    const roomCode = created.roomCode!;
    const dataUrl = `data:image/jpeg;base64,${'A'.repeat(64)}`;
    const alex = await connect(first.port);
    sockets.push(alex);
    const lobby = waitForSync(host, (payload) => payload.public.players.some((player) => player.avatar.type === 'photo'), 'photo roster');
    const joinAck = await emitAck<{ ok: boolean; playerId?: string }>(alex, 'player:join', {
      roomCode,
      name: 'Alex',
      avatar: { type: 'photo', dataUrl },
      ageBracket: '19-35',
    });
    expect(joinAck.ok).toBe(true);
    const hosted = await lobby;
    const avatar = hosted.public.players[0]?.avatar;
    expect(avatar?.type).toBe('photo');
    const href = avatar && avatar.type === 'photo' ? avatar.dataUrl : '';
    expect(href.startsWith('data:')).toBe(false);
    const photo = await fetch(`http://127.0.0.1:${first.port}${href}`);
    expect(photo.ok).toBe(true);
    expect(Buffer.from(await photo.arrayBuffer()).equals(Buffer.from('A'.repeat(64), 'base64'))).toBe(true);

    for (const socket of sockets) socket.close();
    sockets.length = 0;
    await first.server.close();
    closeServer = null;

    const restored = await start({ persist: true });
    const restoredPhoto = await fetch(`http://127.0.0.1:${restored.port}/api/rooms/${roomCode}/avatars/${joinAck.playerId}`);
    expect(restoredPhoto.ok).toBe(true);
    expect(restored.server.rooms.get(roomCode)?.toPublicState().players[0]?.avatar.type).toBe('photo');
    const restoredHref = restored.server.rooms.get(roomCode)?.toPublicState().players[0]?.avatar;
    expect(restoredHref && restoredHref.type === 'photo' ? restoredHref.dataUrl.startsWith('data:') : true).toBe(false);
    fs.rmSync(snapshotPath, { force: true });
    fs.rmSync(path.join(path.dirname(snapshotPath), 'avatars'), { recursive: true, force: true });
  });

  it('answers a join without a room code with a clean error', async () => {
    const { port } = await start();
    const phone = await connect(port);
    sockets.push(phone);
    const ack = await emitAck<{ ok: boolean; message?: string }>(phone, 'player:join', { name: 'Alex' });
    expect(ack).toEqual({ ok: false, message: 'Room not found' });
  });

  it('caps room creation and prunes finished or idle rooms', async () => {
    const { server, port } = await start({
      persist: false,
      maxRooms: 1,
      hostCreateLimit: 4,
      gameOverTtlMs: 80,
      idleRoomTtlMs: 80,
    });
    const host = await connect(port);
    sockets.push(host);
    const first = await emitAck<{ ok: boolean; roomCode?: string; message?: string }>(host, 'host:create', {});
    expect(first.ok).toBe(true);
    const secondHost = await connect(port);
    sockets.push(secondHost);
    const capped = await emitAck<{ ok: boolean; message?: string }>(secondHost, 'host:create', {});
    expect(capped.ok).toBe(false);
    expect(capped.message).toMatch(/capacity/i);

    const room = server.rooms.get(first.roomCode!)!;
    room.phase = 'GAME_OVER';
    room.lastActivityAt = Date.now() - 200;
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(server.rooms.has(first.roomCode!)).toBe(false);

    const idleHost = await connect(port);
    sockets.push(idleHost);
    const idle = await emitAck<{ ok: boolean; roomCode?: string }>(idleHost, 'host:create', {});
    expect(idle.ok).toBe(true);
    idleHost.close();
    host.close();
    secondHost.close();
    await new Promise((resolve) => setTimeout(resolve, 80));
    const idleRoom = server.rooms.get(idle.roomCode!)!;
    idleRoom.lastActivityAt = Date.now() - 200;
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(server.rooms.has(idle.roomCode!)).toBe(false);
  });

  it('rate-limits host:create from the same socket', async () => {
    const { port } = await start({ persist: false, hostCreateLimit: 1, maxRooms: 20 });
    const host = await connect(port);
    sockets.push(host);
    const first = await emitAck<{ ok: boolean }>(host, 'host:create', {});
    expect(first.ok).toBe(true);
    const limited = await emitAck<{ ok: boolean; message?: string }>(host, 'host:create', {});
    expect(limited.ok).toBe(false);
    expect(limited.message).toMatch(/too many rooms/i);
  });
});
