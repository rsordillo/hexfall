import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import type { Avatar } from '../../shared/types.ts';
import { generateRoomCode, GameRoom, isValidAvatar } from './game/stateMachine.ts';
import { detectLanIPv4, joinUrlForRoom, listLanCandidates, resolveJoinBaseUrl, type HeaderBag } from './network.ts';
import { loadSnapshots, saveSnapshots } from './persist.ts';
import type { ClientToServerEvents, ServerToClientEvents } from './types/events.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.resolve(__dirname, '../../web/dist');

export interface HexfallServerOptions {
  timerScale?: number;
  persist?: boolean;
}

export function createHexfallServer(options: HexfallServerOptions = {}) {
  const TIMER_SCALE = options.timerScale ?? Number(process.env.HEXFALL_TIMER_SCALE ?? '1');
  const persistEnabled = options.persist ?? true;
  const PORT = Number(process.env.PORT ?? 3000);

  const app = express();
  const httpServer = createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: true },
    maxHttpBufferSize: 4e6,
  });

  app.set('trust proxy', true);
  app.use(express.json({ limit: '150kb' }));

  const rooms = new Map<string, GameRoom>();
  const creationRequests = new WeakMap<GameRoom, string>();
  const socketMeta = new Map<string, { roomCode: string; playerId?: string; hostToken?: string; seat: 'host' | 'player' }>();
  const tapBuckets = new Map<string, { count: number; resetAt: number }>();

  if (persistEnabled) {
    for (const room of loadSnapshots(TIMER_SCALE)) {
      rooms.set(room.roomCode, room);
    }
  }

  function persist(): void {
    if (!persistEnabled) return;
    saveSnapshots([...rooms.values()]);
  }

  function refreshJoinUrl(room: GameRoom, reqHostBase?: string): void {
    room.lanCandidates = listLanCandidates().map((c) => c.address);
    const base = room.joinUrlOverride || reqHostBase || resolveJoinBaseUrl(null, PORT);
    room.joinUrl = joinUrlForRoom(base, room.roomCode);
  }

  function rateLimit(socketId: string): boolean {
    const now = Date.now();
    const bucket = tapBuckets.get(socketId);
    if (!bucket || now > bucket.resetAt) {
      tapBuckets.set(socketId, { count: 1, resetAt: now + 1000 });
      return true;
    }
    bucket.count += 1;
    return bucket.count <= 20;
  }

  function emitRoom(room: GameRoom): void {
    const now = Date.now();
    for (const [socketId, meta] of socketMeta) {
      if (meta.roomCode !== room.roomCode) continue;
      const sock = io.sockets.sockets.get(socketId);
      if (!sock) continue;
      const youAreHost = Boolean(meta.hostToken && meta.hostToken === room.hostToken);
      sock.emit('state:sync', room.syncFor(meta.playerId ?? null, youAreHost, now));
    }
  }

  function getRoom(code: string): GameRoom | undefined {
    return rooms.get(code.toUpperCase());
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/network', (req, res) => {
    const base = resolveJoinBaseUrl(req, PORT);
    res.json({
      port: PORT,
      lanIp: detectLanIPv4(),
      candidates: listLanCandidates(),
      suggestedBaseUrl: base,
      publicUrl: process.env.PUBLIC_URL ?? null,
    });
  });

  app.get('/', (req, res, next) => {
    const room = typeof req.query.room === 'string' ? req.query.room.trim().toUpperCase() : '';
    if (room) {
      res.redirect(302, `/join/${room}`);
      return;
    }
    next();
  });

  app.use(express.static(WEB_DIST));
  app.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      next();
      return;
    }
    res.sendFile(path.join(WEB_DIST, 'index.html'), (err) => {
      if (err) res.status(503).send('Hexfall frontend is not built yet. Run npm start.');
    });
  });

  function replaceSeat(roomCode: string, seat: 'host' | 'player', exceptId: string, playerId?: string): void {
    for (const [id, meta] of [...socketMeta.entries()]) {
      if (id === exceptId) continue;
      if (meta.roomCode !== roomCode || meta.seat !== seat) continue;
      if (seat === 'player' && meta.playerId !== playerId) continue;
      const other = io.sockets.sockets.get(id);
      socketMeta.delete(id);
      if (other) {
        other.emit('session:ended', { reason: 'replaced' });
        other.disconnect(true);
      }
    }
  }

  function rebindPlayer(socket: Socket<ClientToServerEvents, ServerToClientEvents>, room: GameRoom, token: string): ReturnType<GameRoom['playerByToken']> {
    const existing = room.playerByToken(token);
    if (!existing) return existing;
    room.reconnect(token);
    replaceSeat(room.roomCode, 'player', socket.id, existing.id);
    socket.join(room.roomCode);
    socketMeta.set(socket.id, { roomCode: room.roomCode, playerId: existing.id, seat: 'player' });
    emitRoom(room);
    return existing;
  }

  io.on('connection', (socket) => {
    // Bind the seat before Socket.IO delivers taps buffered while the phone was offline.
    const auth = socket.handshake.auth as { roomCode?: unknown; playerToken?: unknown } | undefined;
    if (typeof auth?.roomCode === 'string' && typeof auth.playerToken === 'string') {
      const room = getRoom(auth.roomCode);
      if (room) rebindPlayer(socket, room, auth.playerToken);
    }

    socket.on('host:create', (payload, ack) => {
      try {
        if (socketMeta.get(socket.id)?.seat === 'player') {
          ack?.({ ok: false, message: 'Host only' });
          return;
        }
        const existingToken = payload?.hostToken;
        const requestId = typeof payload?.requestId === 'string' && /^[a-f0-9]{64}$/.test(payload.requestId)
          ? payload.requestId : undefined;
        if (existingToken || requestId) {
          const found = [...rooms.values()].find((r) =>
            (existingToken && r.hostToken === existingToken && r.phase !== 'GAME_OVER') ||
            (requestId && creationRequests.get(r) === requestId));
          if (found) {
            replaceSeat(found.roomCode, 'host', socket.id);
            socket.join(found.roomCode);
            socketMeta.set(socket.id, { roomCode: found.roomCode, hostToken: found.hostToken, seat: 'host' });
            refreshJoinUrl(found, resolveJoinBaseUrl(socket.request as HeaderBag, PORT));
            emitRoom(found);
            ack?.({ ok: true, roomCode: found.roomCode, hostToken: found.hostToken });
            return;
          }
        }
        const roomCode = generateRoomCode(new Set(rooms.keys()));
        const room = new GameRoom({ roomCode, timerScale: TIMER_SCALE });
        if (requestId) creationRequests.set(room, requestId);
        rooms.set(roomCode, room);
        socket.join(roomCode);
        socketMeta.set(socket.id, { roomCode, hostToken: room.hostToken, seat: 'host' });
        refreshJoinUrl(room, resolveJoinBaseUrl(socket.request as HeaderBag, PORT));
        persist();
        emitRoom(room);
        ack?.({ ok: true, roomCode, hostToken: room.hostToken });
      } catch (err) {
        ack?.({ ok: false, message: err instanceof Error ? err.message : 'Could not create room' });
      }
    });

    socket.on('host:resume', (payload, ack) => {
      const room = getRoom(payload.roomCode);
      if (!room || room.hostToken !== payload.hostToken) {
        ack?.({ ok: false, message: 'Host session not found' });
        return;
      }
      if (socketMeta.get(socket.id)?.seat === 'player') {
        ack?.({ ok: false, message: 'Host only' });
        return;
      }
      replaceSeat(room.roomCode, 'host', socket.id);
      socket.join(room.roomCode);
      socketMeta.set(socket.id, { roomCode: room.roomCode, hostToken: room.hostToken, seat: 'host' });
      refreshJoinUrl(room, resolveJoinBaseUrl(socket.request as HeaderBag, PORT));
      emitRoom(room);
      ack?.({ ok: true, roomCode: room.roomCode, hostToken: room.hostToken });
    });

    socket.on('host:start', (payload) => {
      const room = getRoom(payload.roomCode);
      const meta = socketMeta.get(socket.id);
      if (!room || room.hostToken !== payload.hostToken || meta?.seat !== 'host') {
        socket.emit('room:error', { message: 'Only the host can start the match' });
        return;
      }
      try {
        room.startGame();
        persist();
        emitRoom(room);
      } catch (err) {
        socket.emit('room:error', { message: err instanceof Error ? err.message : 'Could not start' });
      }
    });

    const withHost = (payload: { roomCode: string; hostToken: string }, fn: (room: GameRoom) => void) => {
      const room = getRoom(payload.roomCode);
      const meta = socketMeta.get(socket.id);
      if (!room || room.hostToken !== payload.hostToken || meta?.seat !== 'host') {
        socket.emit('room:error', { message: 'Host only' });
        return;
      }
      try {
        fn(room);
        persist();
        emitRoom(room);
      } catch (err) {
        socket.emit('room:error', { message: err instanceof Error ? err.message : 'Host action failed' });
      }
    };

    socket.on('host:addLobbyTime', (payload) => withHost(payload, (room) => room.addLobbyTime()));
    socket.on('host:fillBots', (payload) => withHost(payload, (room) => room.fillBots(6)));
    socket.on('host:setBotCount', (payload) => withHost(payload, (room) => room.setBotCount(payload.count)));
    socket.on('host:kick', (payload) => withHost(payload, (room) => room.kickPlayer(payload.playerId)));
    socket.on('host:kickAfk', (payload) => withHost(payload, (room) => room.kickAfk()));
    socket.on('host:skipTimer', (payload) => withHost(payload, (room) => room.skipTimer()));
    socket.on('host:continueRound', (payload) => withHost(payload, (room) => room.continueRound(payload.round)));
    socket.on('host:playAgain', (payload) => withHost(payload, (room) => room.playAgain()));
    socket.on('host:endRoom', (payload) => {
      const room = getRoom(payload.roomCode);
      const meta = socketMeta.get(socket.id);
      if (!room || room.hostToken !== payload.hostToken || meta?.seat !== 'host') {
        socket.emit('room:error', { message: 'Host only' });
        return;
      }
      rooms.delete(room.roomCode);
      persist();
      for (const [id, otherMeta] of [...socketMeta.entries()]) {
        if (otherMeta.roomCode !== room.roomCode) continue;
        const other = io.sockets.sockets.get(id);
        socketMeta.delete(id);
        other?.emit('session:ended', { reason: 'room-ended' });
      }
    });

    socket.on('host:setJoinUrl', (payload) => {
      const room = getRoom(payload.roomCode);
      const meta = socketMeta.get(socket.id);
      if (!room || room.hostToken !== payload.hostToken || meta?.seat !== 'host') return;
      room.setJoinUrlOverride(payload.joinUrl);
      refreshJoinUrl(room, resolveJoinBaseUrl(socket.request as HeaderBag, PORT));
      persist();
      emitRoom(room);
    });

    socket.on('player:join', (payload, ack) => {
      try {
        const room = getRoom(payload.roomCode);
        if (!room) throw new Error('Room not found');
        if (payload.playerToken) {
          const existing = rebindPlayer(socket, room, payload.playerToken);
          if (existing) {
            ack?.({ ok: true, playerToken: existing.token, playerId: existing.id, roomCode: room.roomCode });
            return;
          }
        }
        if (!isValidAvatar(payload.avatar as Avatar)) throw new Error('Avatar must be an emoji or a photo under 160 KB');
        if (!payload.ageBracket) throw new Error('Pick an age bracket');
        const player = room.addPlayer(payload.name, payload.avatar, payload.ageBracket);
        socket.join(room.roomCode);
        socketMeta.set(socket.id, { roomCode: room.roomCode, playerId: player.id, seat: 'player' });
        persist();
        emitRoom(room);
        ack?.({ ok: true, playerToken: player.token, playerId: player.id, roomCode: room.roomCode });
      } catch (err) {
        ack?.({ ok: false, message: err instanceof Error ? err.message : 'Could not join' });
      }
    });

    const withPlayer = (fn: (room: GameRoom, playerId: string) => void) => {
      const meta = socketMeta.get(socket.id);
      if (!meta?.playerId || meta.seat !== 'player') {
        socket.emit('room:error', { message: 'Join a room first' });
        return;
      }
      const room = getRoom(meta.roomCode);
      if (!room) {
        socket.emit('room:error', { message: 'Room not found' });
        return;
      }
      try {
        fn(room, meta.playerId);
        persist();
        emitRoom(room);
      } catch (err) {
        socket.emit('room:error', { message: err instanceof Error ? err.message : 'Action failed' });
      }
    };

    socket.on('player:onboarded', () => withPlayer((room, id) => room.completeOnboarding(id)));
    socket.on('player:ready', () => withPlayer((room, id) => room.markReady(id)));
    socket.on('player:move', (payload) => withPlayer((room, id) => room.submitMove(id, payload)));
    socket.on('player:craft', (payload) => withPlayer((room, id) => room.craft(id, payload.item)));
    socket.on('player:usePower', (payload) => withPlayer((room, id) => room.usePower(id, payload.item)));
    socket.on('player:accuse', (payload) => withPlayer((room, id) => room.accuse(id, payload.targetId)));
    socket.on('player:mystery', (payload) => withPlayer((room, id) => room.submitMystery(id, payload.choice)));
    socket.on('player:encounter', (payload) => withPlayer((room, id) => room.submitEncounter(id, payload.choice)));
    socket.on('player:poison', (payload) => withPlayer((room, id) => room.submitPoison(id, payload.targetId)));
    socket.on('player:skipPoison', () => withPlayer((room, id) => room.skipPoison(id)));
    socket.on('player:duelRequest', (payload) => withPlayer((room, id) => room.requestDuel(id, payload.targetId)));
    socket.on('player:duelSkip', () => withPlayer((room, id) => room.skipDuelRequest(id)));
    socket.on('player:duelRespond', (payload) => withPlayer((room, id) => room.respondDuel(id, payload.accept)));
    socket.on('player:minigame', (payload) => {
      if (!rateLimit(socket.id)) {
        socket.emit('room:error', { message: 'Too many taps, slow down' });
        return;
      }
      withPlayer((room, id) => room.submitMinigame(id, payload));
    });

    socket.on('disconnect', () => {
      const meta = socketMeta.get(socket.id);
      socketMeta.delete(socket.id);
      tapBuckets.delete(socket.id);
      if (!meta?.playerId) return;
      const room = getRoom(meta.roomCode);
      if (!room) return;
      const stillConnected = [...socketMeta.values()].some(
        (m) => m.roomCode === meta.roomCode && m.playerId === meta.playerId,
      );
      if (!stillConnected) {
        room.markDisconnected(meta.playerId);
        emitRoom(room);
      }
    });
  });

  const tickTimer = setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      const before = room.phase;
      const changed = room.tick(now);
      if (changed || room.phase !== before) {
        persist();
        emitRoom(room);
      }
    }
  }, 200);

  for (const room of rooms.values()) refreshJoinUrl(room);

  async function close(): Promise<void> {
    clearInterval(tickTimer);
    io.close();
    await new Promise<void>((resolve, reject) => {
      httpServer.close((err) => (err ? reject(err) : resolve()));
    });
  }

  return { app, httpServer, io, rooms, close };
}
