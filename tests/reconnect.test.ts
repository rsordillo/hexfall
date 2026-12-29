import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { createHexpulsionServer } from '../server/src/server.ts';
import type { StateSyncPayload } from '../shared/types.ts';

type Client = Socket;

function connect(port: number, hostname?: string): Promise<Client> {
  return new Promise((resolve, reject) => {
    const socket = io(`http://127.0.0.1:${port}`, {
      transports: ['websocket'], forceNew: true,
      extraHeaders: hostname ? { 'x-forwarded-host': hostname, 'x-forwarded-proto': 'https' } : undefined,
    });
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

function waitForError(socket: Client): Promise<string> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out waiting for room:error')), 3000);
    socket.once('room:error', (payload: { message: string }) => {
      clearTimeout(timer);
      resolve(payload.message);
    });
  });
}

describe('socket reconnect', () => {
  let closeServer: (() => Promise<void>) | null = null;
  const sockets: Client[] = [];

  afterEach(async () => {
    for (const socket of sockets) socket.close();
    sockets.length = 0;
    if (closeServer) await closeServer();
    closeServer = null;
  });

  it('reuses a pending host creation and keeps each room’s QR origin independent', async () => {
    const server = createHexpulsionServer({ persist: false });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;
    const [first, second, resumed] = await Promise.all(['first', 'second', 'first'].map((name) => connect(port, `${name}.example.test`)));
    sockets.push(first!, second!, resumed!);
    const requestId = '0123456789abcdef'.repeat(4);
    const firstSync = waitForSync(first!, (state) => state.youAreHost, 'first room');
    first!.emit('host:create', { requestId }); // The browser never receives an acknowledgement.
    const code = (await firstSync).public.roomCode;
    first!.close();
    const other = await emitAck<{ roomCode: string }>(second!, 'host:create', {});
    const retried = await emitAck<{ roomCode: string; hostToken: string }>(resumed!, 'host:create', { requestId });
    expect(retried.roomCode).toBe(code);
    expect(server.rooms.size).toBe(2);
    await emitAck(resumed!, 'host:resume', retried);
    expect(server.rooms.get(code)?.joinUrl).toContain('https://first.example.test/');
    expect(server.rooms.get(other.roomCode)?.joinUrl).toContain('https://second.example.test/');
  });

  it('rebinds a new socket.id so Ready and Move work after reconnect', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    expect(created.ok).toBe(true);
    const roomCode = created.roomCode!;
    const hostToken = created.hostToken!;

    const joinPlayer = async (name: string, emoji: string) => {
      const socket = await connect(port);
      sockets.push(socket);
      const lobby = waitForSync(socket, (p) => p.public.roomCode === roomCode && Boolean(p.private?.playerId), `${name} join`);
      const ack = await emitAck<{ ok: boolean; playerToken?: string; playerId?: string }>(socket, 'player:join', {
        roomCode,
        name,
        avatar: { type: 'emoji', value: emoji },
        ageBracket: '19-35',
      });
      expect(ack.ok).toBe(true);
      await lobby;
      return { socket, token: ack.playerToken!, playerId: ack.playerId! };
    };

    const alex = await joinPlayer('Alex', '🦊');
    const blair = await joinPlayer('Blair', '🐻');

    alex.socket.emit('player:onboarded');
    blair.socket.emit('player:onboarded');
    await waitForSync(alex.socket, (p) => Boolean(p.public.players.find((pl) => pl.id === alex.playerId)?.onboarded), 'alex onboarded');
    const roleWait = waitForSync(alex.socket, (p) => p.public.phase === 'ROLE_REVEAL', 'role reveal');
    host.emit('host:start', { roomCode, hostToken });
    await roleWait;

    const moveWait = waitForSync(alex.socket, (p) => p.public.phase === 'MOVEMENT', 'movement');
    alex.socket.emit('player:ready');
    blair.socket.emit('player:ready');
    host.emit('host:skipPresentation', { roomCode, hostToken });
    host.emit('host:skipTimer', { roomCode, hostToken });
    await moveWait;

    const firstId = alex.socket.id;
    alex.socket.close();
    await new Promise((r) => setTimeout(r, 80));

    const stranded = await connect(port);
    sockets.push(stranded);
    const strandedError = waitForError(stranded);
    stranded.emit('player:ready');
    expect(await strandedError).toBe('Join a room first');
    stranded.close();

    const alexAgain = await connect(port);
    sockets.push(alexAgain);
    expect(alexAgain.id).not.toBe(firstId);
    const reboundWait = waitForSync(alexAgain, (p) => p.private?.playerId === alex.playerId, 'rebind');
    const rebound = await emitAck<{ ok: boolean; playerToken?: string }>(alexAgain, 'player:join', {
      roomCode,
      name: 'Player',
      avatar: { type: 'emoji', value: '🦊' },
      ageBracket: '19-35',
      playerToken: alex.token,
    });
    expect(rebound.ok).toBe(true);
    await reboundWait;

    const moveSync = waitForSync(
      alexAgain,
      (p) => p.private?.playerId === alex.playerId && Boolean(p.private.pendingMove),
      'move after reconnect',
    );
    const me = server.rooms.get(roomCode)!.playerById(alex.playerId)!;
    alexAgain.emit('player:move', { q: me.q, r: me.r });
    const moved = await moveSync;
    expect(moved.private?.submittedMove).toBe(true);
    expect(moved.public.phase).toBe('MOVEMENT');

    const blairPos = server.rooms.get(roomCode)!.playerById(blair.playerId)!;
    blair.socket.emit('player:move', { q: blairPos.q, r: blairPos.r });

    for (let i = 0; i < 10; i++) {
      const { phase, round } = server.rooms.get(roomCode)!;
      if (phase === 'NEXT_ROUND_READY') break;
      const next = waitForSync(alexAgain, (p) => p.public.phase !== phase, `skip ${phase}`);
      if (phase === 'ROUND_SUMMARY_AND_COLLAPSE') host.emit('host:continueRound', { roomCode, hostToken, round });
      else host.emit('host:skipTimer', { roomCode, hostToken });
      await next;
    }
    expect(server.rooms.get(roomCode)!.phase).toBe('NEXT_ROUND_READY');

    alexAgain.close();
    await new Promise((r) => setTimeout(r, 80));
    const alexReady = await connect(port);
    sockets.push(alexReady);
    const readyRebound = waitForSync(alexReady, (p) => p.private?.playerId === alex.playerId, 'ready rebind');
    const reboundReady = await emitAck<{ ok: boolean }>(alexReady, 'player:join', {
      roomCode,
      name: 'Player',
      avatar: { type: 'emoji', value: '🦊' },
      ageBracket: '19-35',
      playerToken: alex.token,
    });
    expect(reboundReady.ok).toBe(true);
    await readyRebound;

    const readySync = waitForSync(
      alexReady,
      (p) => Boolean(p.public.players.find((pl) => pl.id === alex.playerId)?.ready),
      'ready after reconnect',
    );
    alexReady.emit('player:ready');
    const ready = await readySync;
    expect(ready.public.players.find((pl) => pl.id === alex.playerId)?.ready).toBe(true);
  }, 20000);

  it('applies a tap queued while offline once the phone reconnects with its seat token', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;
    const host = await connect(port);
    sockets.push(host);
    const { roomCode } = await emitAck<{ roomCode: string }>(host, 'host:create', {});
    const first = await connect(port);
    sockets.push(first);
    const joined = await emitAck<{ ok: boolean; playerToken: string; playerId: string }>(first, 'player:join', {
      roomCode, name: 'Alex', avatar: { type: 'emoji', value: '🦊' }, ageBracket: '19-35',
    });
    first.close();
    await new Promise((r) => setTimeout(r, 80));

    // Socket.IO flushes emits buffered while offline before any 'connect' handler can rejoin.
    const phone = io(`http://127.0.0.1:${port}`, {
      transports: ['websocket'], forceNew: true, autoConnect: false,
      auth: { roomCode, playerToken: joined.playerToken },
    });
    sockets.push(phone);
    const errors: string[] = [];
    phone.on('room:error', (payload: { message: string }) => errors.push(payload.message));
    const readySync = waitForSync(phone, (p) => Boolean(p.public.players.find((pl) => pl.id === joined.playerId)?.ready), 'queued ready');
    phone.emit('player:ready');
    phone.connect();
    const synced = await readySync;
    expect(synced.private?.playerId).toBe(joined.playerId);
    expect(errors).toEqual([]);
  }, 10000);

  it('keeps a high-resolution photo avatar across join, broadcast, and reconnect', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;
    const dataUrl = `data:image/jpeg;base64,${'A'.repeat(Math.ceil((110 * 1024 * 4) / 3))}`;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string }>(host, 'host:create', {});
    const roomCode = created.roomCode!;
    const hostLobby = waitForSync(host, (p) => p.public.players.some((pl) => pl.avatar.type === 'photo'), 'host photo roster');

    const alex = await connect(port);
    sockets.push(alex);
    const joinAck = await emitAck<{ ok: boolean; playerToken?: string; playerId?: string; message?: string }>(alex, 'player:join', {
      roomCode,
      name: 'Alex',
      avatar: { type: 'photo', dataUrl },
      ageBracket: '19-35',
    });
    expect(joinAck.ok).toBe(true);
    const hosted = await hostLobby;
    const hostedAvatar = hosted.public.players[0]?.avatar;
    expect(hostedAvatar?.type).toBe('photo');
    expect(hostedAvatar && hostedAvatar.type === 'photo' ? hostedAvatar.dataUrl : '').toMatch(
      new RegExp(`^/api/rooms/${roomCode}/avatars/${joinAck.playerId}\\?v=`),
    );
    const hostedPhoto = await fetch(`http://127.0.0.1:${port}${hostedAvatar && hostedAvatar.type === 'photo' ? hostedAvatar.dataUrl : ''}`);
    expect(hostedPhoto.ok).toBe(true);
    expect(hostedPhoto.headers.get('cache-control')).toMatch(/immutable/);
    expect(Buffer.from(await hostedPhoto.arrayBuffer()).equals(Buffer.from(dataUrl.split(',')[1]!, 'base64'))).toBe(true);

    alex.close();
    await new Promise((r) => setTimeout(r, 80));
    const alexAgain = await connect(port);
    sockets.push(alexAgain);
    const reboundWait = waitForSync(
      alexAgain,
      (p) => p.private?.playerId === joinAck.playerId && p.public.players[0]?.avatar.type === 'photo',
      'photo after reconnect',
    );
    const rebound = await emitAck<{ ok: boolean }>(alexAgain, 'player:join', {
      roomCode,
      name: 'Player',
      avatar: { type: 'emoji', value: '🦊' },
      ageBracket: '19-35',
      playerToken: joinAck.playerToken,
    });
    expect(rebound.ok).toBe(true);
    const reboundState = await reboundWait;
    const reboundAvatar = reboundState.public.players[0]?.avatar;
    expect(reboundAvatar?.type).toBe('photo');
    expect(reboundAvatar && reboundAvatar.type === 'photo' ? reboundAvatar.dataUrl : '').toMatch(
      new RegExp(`^/api/rooms/${roomCode}/avatars/${joinAck.playerId}\\?v=`),
    );
  }, 20000);

  it('rejects start until onboarding finishes and invalidates seats when the host ends the room', async () => {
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
    const joinAck = await emitAck<{ ok: boolean; playerToken?: string; playerId?: string }>(alex, 'player:join', {
      roomCode,
      name: 'Alex',
      avatar: { type: 'emoji', value: '🦊' },
      ageBracket: '19-35',
    });
    expect(joinAck.ok).toBe(true);
    const blair = await connect(port);
    sockets.push(blair);
    await emitAck(blair, 'player:join', {
      roomCode,
      name: 'Blair',
      avatar: { type: 'emoji', value: '🐻' },
      ageBracket: '19-35',
    });

    const blocked = waitForError(host);
    host.emit('host:start', { roomCode, hostToken });
    expect(await blocked).toMatch(/how-to-play|onboarding/i);

    alex.emit('player:onboarded');
    blair.emit('player:onboarded');
    await waitForSync(alex, (p) => p.public.players.every((pl) => pl.onboarded), 'onboarded');

    const playerHost = waitForError(alex);
    alex.emit('host:start', { roomCode, hostToken });
    expect(await playerHost).toMatch(/host/i);

    const ended = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for session:ended')), 4000);
      alex.once('session:ended', (payload: { reason: string }) => {
        clearTimeout(timer);
        resolve(payload.reason);
      });
    });
    host.emit('host:endRoom', { roomCode, hostToken });
    expect(await ended).toBe('room-ended');
    expect(server.rooms.has(roomCode)).toBe(false);
  }, 20000);
});
