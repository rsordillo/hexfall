import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { ALL_READY_COUNTDOWN_MS } from '../shared/gameRules.ts';
import { createHexpulsionServer } from '../server/src/server.ts';
import type { StateSyncPayload } from '../shared/types.ts';
import {
  finishMinigamesWithScores,
  makeRoom,
  readyAll,
  resolveEncountersPeacefully,
  skipSolos,
  stayAll,
} from './helpers.ts';

describe('5s all-ready countdown', () => {
  it('starts a 5s countdown when everyone is ready, then auto-starts the next round', () => {
    const room = makeRoom(3, 61);
    readyAll(room);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    room.continueRound(room.round, 70_000);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    const readyAt = 70_100;
    for (const player of room.living()) room.markReady(player.id, readyAt);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    expect(room.allReadyCountdown).toBe(true);
    expect(room.phaseEndsAt).toBe(readyAt + ALL_READY_COUNTDOWN_MS);
    expect(room.toPublicState(readyAt).allReadyCountdown).toBe(true);
    room.tick(readyAt + ALL_READY_COUNTDOWN_MS - 1);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    room.tick(readyAt + ALL_READY_COUNTDOWN_MS);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('lets the host skip the 5s countdown immediately', () => {
    const room = makeRoom(3, 62);
    for (const player of room.living()) room.markReady(player.id, 2_000);
    expect(room.allReadyCountdown).toBe(true);
    room.skipTimer(2_100);
    expect(room.phase).toBe('MOVEMENT');
  });
});

describe('host pause and resume', () => {
  it('freezes the remaining timer, blocks expiry while paused, and resumes from the leftover time', () => {
    const room = makeRoom(3, 71);
    readyAll(room, 2_000);
    expect(room.phase).toBe('MOVEMENT');
    const endsAt = room.phaseEndsAt!;
    const pauseAt = endsAt - 4_000;
    room.pause(pauseAt);
    expect(room.paused).toBe(true);
    expect(room.pausedRemainingMs).toBe(4_000);
    expect(room.tick(pauseAt + 20_000)).toBe(false);
    expect(room.phase).toBe('MOVEMENT');
    expect(room.liveNow(pauseAt + 20_000)).toBe(pauseAt);
    room.resume(pauseAt + 20_000);
    expect(room.paused).toBe(false);
    expect(room.phaseEndsAt).toBe(pauseAt + 20_000 + 4_000);
    room.tick(pauseAt + 20_000 + 3_999);
    expect(room.phase).toBe('MOVEMENT');
    room.tick(pauseAt + 20_000 + 4_000);
    expect(room.phase).not.toBe('MOVEMENT');
  });

  it('rejects lobby pauses and minigame input while paused', () => {
    const lobby = makeRoom(2, 80);
    lobby.phase = 'LOBBY';
    lobby.pause(1_000);
    expect(lobby.paused).toBe(false);

    const room = makeRoom(3, 81);
    readyAll(room, 2_000);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    room.placePlayer(room.players[2]!.id, 1, 0);
    stayAll(room, 3_000);
    skipSolos(room, 4_000);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(20_000);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const game = room.miniGames[0]!;
    expect(game).toBeTruthy();
    room.pause(game.playStartsAt + 10);
    expect(() => room.submitMinigame(game.playerIds[0]!, { gameId: game.id, speedTap: true }, game.playStartsAt + 20)).toThrow(/paused/i);
    room.resume(game.playStartsAt + 5_000);
    expect(room.paused).toBe(false);
  });

  it('does not extend disconnect grace for drops that happen during a pause', () => {
    const room = makeRoom(2, 82);
    readyAll(room, 2_000);
    const alex = room.players[0]!;
    room.pause(3_000);
    room.markDisconnected(alex.id, 8_000);
    expect(alex.disconnectedAt).toBe(3_000);
    room.resume(13_000);
    expect(alex.disconnectedAt).toBe(13_000);
  });

  it('reports a state change when the resumed tick starts the ready countdown', () => {
    const room = makeRoom(2, 83);
    room.pause(1_500);
    for (const player of room.living()) room.markReady(player.id, 1_600);
    expect(room.allReadyCountdown).toBe(false);
    room.resume(4_000);
    expect(room.tick(4_000)).toBe(true);
    expect(room.allReadyCountdown).toBe(true);
    expect(room.phase).toBe('ROLE_REVEAL');
  });

  it('also freezes the 5s between-round countdown', () => {
    const room = makeRoom(3, 72);
    for (const player of room.living()) room.markReady(player.id, 2_000);
    expect(room.allReadyCountdown).toBe(true);
    room.pause(3_000);
    expect(room.pausedRemainingMs).toBe(4_000);
    room.tick(20_000);
    expect(room.phase).toBe('ROLE_REVEAL');
    room.resume(20_000);
    expect(room.phaseEndsAt).toBe(24_000);
    room.tick(24_000);
    expect(room.phase).toBe('MOVEMENT');
  });
});

describe('host pause socket authorization', () => {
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

  it('lets only the host pause and resume, and publishes the paused flag', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;
    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    const roomCode = created.roomCode!;
    const hostToken = created.hostToken!;
    const alex = await connect(port);
    sockets.push(alex);
    await emitAck(alex, 'player:join', {
      roomCode,
      name: 'Alex',
      avatar: { type: 'emoji', value: '🦊' },
      ageBracket: '19-35',
    });
    const blair = await connect(port);
    sockets.push(blair);
    await emitAck(blair, 'player:join', {
      roomCode,
      name: 'Blair',
      avatar: { type: 'emoji', value: '🐻' },
      ageBracket: '19-35',
    });
    alex.emit('player:onboarded');
    blair.emit('player:onboarded');
    host.emit('host:setBotCount', { roomCode, hostToken, count: 0 });
    host.emit('host:start', { roomCode, hostToken });
    await waitForSync(host, (payload) => payload.public.phase === 'ROLE_REVEAL', 'role reveal');

    const blocked = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for host-only error')), 4000);
      alex.once('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
    alex.emit('host:pause', { roomCode, hostToken });
    expect(await blocked).toMatch(/host only/i);
    expect(server.rooms.get(roomCode)?.paused).toBe(false);

    host.emit('host:pause', { roomCode, hostToken });
    const paused = await waitForSync(host, (payload) => payload.public.paused, 'paused');
    expect(paused.public.pausedRemainingMs).toBeGreaterThan(0);
    host.emit('host:resumePlay', { roomCode, hostToken });
    const resumed = await waitForSync(host, (payload) => !payload.public.paused, 'resumed');
    expect(resumed.public.paused).toBe(false);
  }, 20000);
});
