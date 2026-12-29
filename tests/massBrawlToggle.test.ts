import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { createHexpulsionServer } from '../server/src/server.ts';
import type { StateSyncPayload } from '../shared/types.ts';
import { makeRoom, playPeacefulRound, readyAll } from './helpers.ts';

const emoji = (value: string) => ({ type: 'emoji' as const, value });

function lobbyRoom(playerCount = 4, seed = 11): GameRoom {
  const room = new GameRoom({ roomCode: 'BRAW', seed, timerScale: 1, presentationPacing: false });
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

describe('Mass Brawl lobby toggle', () => {
  it('defaults Mass Brawl to on and still schedules the usual boxes', () => {
    const room = lobbyRoom();
    expect(room.includeMassBrawl).toBe(true);
    expect(room.toPublicState().includeMassBrawl).toBe(true);
    room.startGame(1_000);
    expect(room.roundUpSpawnRounds).toHaveLength(2);
  });

  it('lets the host turn Mass Brawl on and off in the lobby', () => {
    const room = lobbyRoom();
    room.setIncludeMassBrawl(false);
    expect(room.includeMassBrawl).toBe(false);
    expect(room.toPublicState().includeMassBrawl).toBe(false);
    room.setIncludeMassBrawl(true);
    expect(room.toPublicState().includeMassBrawl).toBe(true);
  });

  it('rejects Mass Brawl changes after the match starts and restores the setting from a snapshot', () => {
    const room = lobbyRoom();
    room.setIncludeMassBrawl(false);
    const restored = GameRoom.fromSnapshot(room.toSnapshot(), 1);
    expect(restored.includeMassBrawl).toBe(false);
    expect(restored.toPublicState().includeMassBrawl).toBe(false);
    room.startGame(1_000);
    expect(() => room.setIncludeMassBrawl(true)).toThrow(/lobby/);
    expect(room.includeMassBrawl).toBe(false);
  });

  it('keeps Mass Brawl on when an older snapshot has no host toggle field', () => {
    const room = lobbyRoom();
    const snap = room.toSnapshot();
    delete snap.includeMassBrawl;
    snap.roundUpBanner = 'Round-up box on hex B2. Step on it to pull everyone else to the centre.';
    snap.damageFeed = [{ id: 'e1', kind: 'mystery', text: 'A Round-up box appeared on hex B2.' }];
    const restored = GameRoom.fromSnapshot(snap, 1);
    expect(restored.includeMassBrawl).toBe(true);
    expect(restored.roundUpBanner).toMatch(/Mass Brawl box/);
    expect(restored.damageFeed[0]?.text).toMatch(/Mass Brawl box appeared/);
  });

  it('rewrites only legacy Mass Brawl system messages and leaves player names alone', () => {
    const room = lobbyRoom();
    const snap = room.toSnapshot();
    snap.roundUpBanner = 'Round-up! Round Up stayed out. Everyone else was pulled to the centre for a Centre Brawl.';
    snap.damageFeed = [
      { id: 'e1', kind: 'elim', text: 'Round Up has been eliminated.' },
      { id: 'e2', kind: 'mystery', text: 'Round-up! Round Up stayed out. Everyone else was pulled to the centre for a centre Duel.' },
      { id: 'e3', kind: 'info', text: 'The Round-up box vanished when its hex fell.' },
    ];
    snap.lastSummary = [
      { id: 'e4', kind: 'elim', text: 'Round-up has been eliminated.' },
      { id: 'e5', kind: 'elim', text: 'Round-up! has been eliminated.' },
    ];
    const restored = GameRoom.fromSnapshot(snap, 1);
    expect(restored.roundUpBanner).toBe('Mass Brawl! Round Up stayed out. Everyone else was pulled to the centre for a Centre Brawl.');
    expect(restored.damageFeed.map((event) => event.text)).toEqual([
      'Round Up has been eliminated.',
      'Mass Brawl! Round Up stayed out. Everyone else was pulled to the centre for a centre Duel.',
      'The Mass Brawl box vanished when its hex fell.',
    ]);
    expect(restored.lastSummary.map((event) => event.text)).toEqual([
      'Round-up has been eliminated.',
      'Round-up! has been eliminated.',
    ]);
  });

  it('skips Mass Brawl when the host turns it off and still finishes the match', () => {
    const room = lobbyRoom(5, 21);
    room.setIncludeMassBrawl(false);
    room.startGame(1_000);
    for (const hex of room.map) {
      hex.tile = 'wood';
      hex.revealed = true;
    }
    expect(room.roundUpSpawnRounds).toHaveLength(0);
    readyAll(room);
    for (let i = 0; i < 12 && room.phase !== 'GAME_OVER'; i++) {
      expect(room.activeRoundUp).toBeNull();
      expect(room.toPublicState().map.some((hex) => hex.roundUp)).toBe(false);
      expect(room.toPublicState().roundUpBanner).toBeNull();
      playPeacefulRound(room);
    }
    expect(room.roundUpSpawnedCount).toBe(0);
    expect(room.roundUpTriggeredCount).toBe(0);
    playUntilOver(room);
    expect(room.phase).toBe('GAME_OVER');
    expect(room.winnerId).toBeTruthy();
    expect(room.living().length).toBeLessThanOrEqual(1);
  });

  it('still triggers Mass Brawl on the default on setting and uses Mass Brawl copy', () => {
    const room = makeRoom(5, 8);
    expect(room.includeMassBrawl).toBe(true);
    readyAll(room);
    for (let i = 0; i < 12; i++) {
      if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') readyAll(room);
      if (room.phase === 'MOVEMENT' && room.activeRoundUp) break;
      playPeacefulRound(room);
    }
    expect(room.activeRoundUp).toBeTruthy();
    expect(room.toPublicState().roundUpBanner).toMatch(/Mass Brawl box/);
    expect(room.damageFeed.some((event) => event.text.includes('Mass Brawl box appeared'))).toBe(true);
  });
});

describe('Mass Brawl lobby sockets', () => {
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

  it('broadcasts the host Mass Brawl toggle and rejects players and mid-game changes', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    expect(created.ok).toBe(true);

    expect(server.rooms.get(created.roomCode!)?.toPublicState().includeMassBrawl).toBe(true);

    const turnedOff = waitForSync(host, (payload) => payload.public.includeMassBrawl === false, 'mass brawl off');
    host.emit('host:setIncludeMassBrawl', { roomCode: created.roomCode, hostToken: created.hostToken, includeMassBrawl: false });
    expect((await turnedOff).public.includeMassBrawl).toBe(false);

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
      const timer = setTimeout(() => reject(new Error('player Mass Brawl toggle was not rejected')), 4000);
      player.on('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
    player.emit('host:setIncludeMassBrawl', { roomCode: created.roomCode, hostToken: created.hostToken, includeMassBrawl: true });
    expect(await playerRejected).toMatch(/Host only/);
    expect(server.rooms.get(created.roomCode!)?.includeMassBrawl).toBe(false);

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
      const timer = setTimeout(() => reject(new Error('mid-game Mass Brawl toggle was not rejected')), 4000);
      host.on('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
    host.emit('host:setIncludeMassBrawl', { roomCode: created.roomCode, hostToken: created.hostToken, includeMassBrawl: true });
    expect(await midGameRejected).toMatch(/lobby/);
    expect(server.rooms.get(created.roomCode!)?.includeMassBrawl).toBe(false);
  });
});
