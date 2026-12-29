import express from 'express';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import type { Avatar, PublicRoomState } from '../../shared/types.ts';
import { decodePhotoAvatar, generateRoomCode, GameRoom, isValidAvatar } from './game/stateMachine.ts';
import { detectLanIPv4, joinUrlForRoom, listLanCandidates, resolveJoinBaseUrl, type HeaderBag } from './network.ts';
import { flushSnapshots, loadSnapshots, queueSnapshots } from './persist.ts';
import type { ClientToServerEvents, MiniGameSubmitPayload, ServerToClientEvents } from './types/events.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIST = path.resolve(__dirname, '../../web/dist');

const DEFAULT_MAX_ROOMS = 200;
const DEFAULT_GAME_OVER_TTL_MS = 15 * 60 * 1000;
const DEFAULT_IDLE_ROOM_TTL_MS = 60 * 60 * 1000;
const DEFAULT_HOST_CREATE_LIMIT = 8;
const HOST_CREATE_WINDOW_MS = 60_000;
const TAP_BROADCAST_MS = 120;
const PERSIST_DEBOUNCE_MS = 3000;
const RAPID_TAP_KINDS = new Set(['speed_tap', 'quick_draw', 'hex_tap']);

export interface HexpulsionServerOptions {
  timerScale?: number;
  persist?: boolean;
  maxRooms?: number;
  gameOverTtlMs?: number;
  idleRoomTtlMs?: number;
  hostCreateLimit?: number;
}

export function createHexpulsionServer(options: HexpulsionServerOptions = {}) {
  const TIMER_SCALE = options.timerScale ?? Number(process.env.HEXPULSION_TIMER_SCALE ?? '1');
  const persistEnabled = options.persist ?? true;
  const PORT = Number(process.env.PORT ?? 3000);
  const MAX_ROOMS = options.maxRooms ?? DEFAULT_MAX_ROOMS;
  const GAME_OVER_TTL_MS = options.gameOverTtlMs ?? DEFAULT_GAME_OVER_TTL_MS;
  const IDLE_ROOM_TTL_MS = options.idleRoomTtlMs ?? DEFAULT_IDLE_ROOM_TTL_MS;
  const HOST_CREATE_LIMIT = options.hostCreateLimit ?? DEFAULT_HOST_CREATE_LIMIT;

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
  const hostCreateBuckets = new Map<string, { count: number; resetAt: number }>();
  const emitTimers = new Map<string, ReturnType<typeof setTimeout>>();
  let persistTimer: ReturnType<typeof setTimeout> | null = null;
  let persistDirty = false;

  if (persistEnabled) {
    for (const room of loadSnapshots(TIMER_SCALE)) {
      rooms.set(room.roomCode, room);
    }
  }

  const roomList = () => [...rooms.values()];

  function persist(): void {
    if (!persistEnabled) return;
    persistDirty = false;
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    queueSnapshots(roomList);
  }

  function persistSoon(): void {
    if (!persistEnabled) return;
    persistDirty = true;
    if (persistTimer) return;
    persistTimer = setTimeout(() => {
      persistTimer = null;
      if (!persistDirty) return;
      persistDirty = false;
      queueSnapshots(roomList);
    }, PERSIST_DEBOUNCE_MS);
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
    return bucket.count <= 160;
  }

  function clientIp(socket: Socket<ClientToServerEvents, ServerToClientEvents>): string {
    const forwarded = socket.handshake.headers['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) return forwarded.split(',')[0]!.trim();
    return socket.handshake.address || socket.id;
  }

  function allowHostCreate(socket: Socket<ClientToServerEvents, ServerToClientEvents>): boolean {
    const now = Date.now();
    const keys = [`sock:${socket.id}`, `ip:${clientIp(socket)}`];
    for (const key of keys) {
      const bucket = hostCreateBuckets.get(key);
      if (!bucket || now > bucket.resetAt) {
        hostCreateBuckets.set(key, { count: 1, resetAt: now + HOST_CREATE_WINDOW_MS });
        continue;
      }
      bucket.count += 1;
      if (bucket.count > HOST_CREATE_LIMIT) return false;
    }
    return true;
  }

  function roomHasRapidTaps(room: GameRoom): boolean {
    return room.phase === 'MINIGAMES_AND_BOXES'
      && room.miniGames.some((game) => RAPID_TAP_KINDS.has(game.kind));
  }

  function isImmediateMinigame(payload: MiniGameSubmitPayload): boolean {
    return Boolean(
      payload.hexTapDone
      || payload.speedTapDone
      || payload.quickDrawDone
      || payload.tapToStart,
    );
  }

  function emitRoomNow(room: GameRoom): void {
    const pending = emitTimers.get(room.roomCode);
    if (pending) {
      clearTimeout(pending);
      emitTimers.delete(room.roomCode);
    }
    const wallNow = Date.now();
    const now = room.liveNow(wallNow);
    room.touch(wallNow);
    const hostPublic = room.toPublicState(now, null);
    for (const [socketId, meta] of socketMeta) {
      if (meta.roomCode !== room.roomCode) continue;
      const sock = io.sockets.sockets.get(socketId);
      if (!sock) continue;
      const youAreHost = Boolean(meta.hostToken && meta.hostToken === room.hostToken);
      const publicState = meta.playerId ? room.toPublicState(now, meta.playerId) : hostPublic;
      sock.emit('state:sync', syncPayload(room, publicState, meta.playerId ?? null, youAreHost));
    }
    flushTradeNotices(room);
  }

  function flushTradeNotices(room: GameRoom): void {
    for (const notice of room.takeTradeNotices()) {
      for (const [socketId, meta] of socketMeta) {
        if (meta.roomCode !== room.roomCode) continue;
        const sock = io.sockets.sockets.get(socketId);
        if (!sock) continue;
        if (notice.playerIds === 'room') {
          if (meta.seat === 'host') sock.emit('toast', { message: notice.message });
        } else if (meta.playerId && notice.playerIds.includes(meta.playerId)) {
          sock.emit('toast', { message: notice.message });
        }
      }
    }
  }

  function syncPayload(
    room: GameRoom,
    publicState: PublicRoomState,
    playerId: string | null,
    youAreHost: boolean,
  ) {
    return {
      public: youAreHost ? publicState : { ...publicState, roundWashup: null },
      private: playerId ? room.toPrivateState(playerId, room.liveNow()) : null,
      youAreHost,
    };
  }

  function emitRoom(room: GameRoom, immediate = true): void {
    if (immediate || !roomHasRapidTaps(room)) {
      emitRoomNow(room);
      return;
    }
    if (emitTimers.has(room.roomCode)) return;
    emitTimers.set(room.roomCode, setTimeout(() => {
      emitTimers.delete(room.roomCode);
      const current = rooms.get(room.roomCode);
      if (current) emitRoomNow(current);
    }, TAP_BROADCAST_MS));
  }

  function getRoom(code: unknown): GameRoom | undefined {
    return typeof code === 'string' ? rooms.get(code.toUpperCase()) : undefined;
  }

  function connectedCount(roomCode: string): number {
    let count = 0;
    for (const meta of socketMeta.values()) {
      if (meta.roomCode === roomCode) count += 1;
    }
    return count;
  }

  function dropRoom(room: GameRoom, reason: 'room-ended' | 'kicked' = 'room-ended'): void {
    rooms.delete(room.roomCode);
    const pending = emitTimers.get(room.roomCode);
    if (pending) {
      clearTimeout(pending);
      emitTimers.delete(room.roomCode);
    }
    persist();
    for (const [id, otherMeta] of [...socketMeta.entries()]) {
      if (otherMeta.roomCode !== room.roomCode) continue;
      const other = io.sockets.sockets.get(id);
      socketMeta.delete(id);
      other?.emit('session:ended', { reason });
    }
  }

  function pruneRooms(now: number): void {
    for (const room of [...rooms.values()]) {
      const idleFor = now - room.lastActivityAt;
      const finished = room.phase === 'GAME_OVER' && idleFor >= GAME_OVER_TTL_MS;
      const abandoned = connectedCount(room.roomCode) === 0 && idleFor >= IDLE_ROOM_TTL_MS;
      if (finished || abandoned) dropRoom(room);
    }
  }

  function disconnectKickedPlayer(roomCode: string, playerId: string): void {
    for (const [id, meta] of [...socketMeta.entries()]) {
      if (meta.roomCode !== roomCode || meta.playerId !== playerId) continue;
      const other = io.sockets.sockets.get(id);
      socketMeta.delete(id);
      if (!other) continue;
      other.emit('session:ended', { reason: 'kicked' });
      other.disconnect(true);
    }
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

  app.get('/api/rooms/:code/avatars/:playerId', (req, res) => {
    const room = getRoom(req.params.code ?? '');
    const player = room?.playerById(req.params.playerId ?? '');
    if (!player || player.avatar.type !== 'photo') {
      res.status(404).json({ ok: false, message: 'Avatar not found' });
      return;
    }
    const decoded = decodePhotoAvatar(player.avatar.dataUrl);
    if (!decoded) {
      res.status(404).json({ ok: false, message: 'Avatar not found' });
      return;
    }
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Content-Type', decoded.mime);
    res.send(decoded.bytes);
  });

  app.get('/', (req, res, next) => {
    const room = typeof req.query.room === 'string' ? req.query.room.trim().toUpperCase() : '';
    if (room) {
      res.redirect(302, `/join/${room}`);
      return;
    }
    next();
  });

  app.use('/assets', express.static(path.join(WEB_DIST, 'assets'), { maxAge: '1y', immutable: true }));
  app.use(express.static(WEB_DIST, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  }));
  app.use((req, res, next) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(WEB_DIST, 'index.html'), (err) => {
      if (err) res.status(503).send('Hexpulsion frontend is not built yet. Run npm start.');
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

  function rebindPlayer(
    socket: Socket<ClientToServerEvents, ServerToClientEvents>,
    room: GameRoom,
    token: string,
    emit = true,
  ): ReturnType<GameRoom['playerByToken']> {
    const existing = room.playerByToken(token);
    if (!existing) return existing;
    room.reconnect(token);
    replaceSeat(room.roomCode, 'player', socket.id, existing.id);
    socket.join(room.roomCode);
    socketMeta.set(socket.id, { roomCode: room.roomCode, playerId: existing.id, seat: 'player' });
    if (emit) emitRoom(room);
    return existing;
  }

  io.on('connection', (socket) => {
    // Bind the seat before Socket.IO delivers taps buffered while the phone was offline.
    const auth = socket.handshake.auth as { roomCode?: unknown; playerToken?: unknown } | undefined;
    let handshakeRebound = false;
    if (typeof auth?.roomCode === 'string' && typeof auth.playerToken === 'string') {
      const room = getRoom(auth.roomCode);
      if (room && rebindPlayer(socket, room, auth.playerToken, false)) handshakeRebound = true;
    }
    if (handshakeRebound) {
      setTimeout(() => {
        const meta = socketMeta.get(socket.id);
        if (!meta) return;
        const room = getRoom(meta.roomCode);
        if (room) emitRoom(room);
      }, 0);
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
        if (!allowHostCreate(socket)) {
          ack?.({ ok: false, message: 'Too many rooms created. Wait a minute and try again.' });
          return;
        }
        if (rooms.size >= MAX_ROOMS) {
          ack?.({ ok: false, message: `Server is at capacity (${MAX_ROOMS} rooms). Try again later.` });
          return;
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
    socket.on('host:setIncludeTrivia', (payload) => withHost(payload, (room) => room.setIncludeTrivia(payload.includeTrivia)));
    socket.on('host:setIncludeMassBrawl', (payload) => withHost(payload, (room) => room.setIncludeMassBrawl(payload.includeMassBrawl)));
    socket.on('host:setIncludeMurderer', (payload) => withHost(payload, (room) => room.setIncludeMurderer(payload.includeMurderer)));
    socket.on('host:toggleMiniGame', (payload) => withHost(payload, (room) => room.toggleMiniGame(payload.kind, payload.enabled)));
    socket.on('host:enableAllMiniGames', (payload) => withHost(payload, (room) => room.enableAllMiniGames()));
    socket.on('host:kick', (payload) => {
      const room = getRoom(payload.roomCode);
      const meta = socketMeta.get(socket.id);
      if (!room || room.hostToken !== payload.hostToken || meta?.seat !== 'host') {
        socket.emit('room:error', { message: 'Host only' });
        return;
      }
      try {
        room.kickPlayer(payload.playerId);
        disconnectKickedPlayer(room.roomCode, payload.playerId);
        persist();
        emitRoom(room);
      } catch (err) {
        socket.emit('room:error', { message: err instanceof Error ? err.message : 'Host action failed' });
      }
    });
    socket.on('host:kickAfk', (payload) => withHost(payload, (room) => {
      const afkIds = room.players.filter((p) => !p.isBot && !p.connected).map((p) => p.id);
      room.kickAfk();
      for (const id of afkIds) disconnectKickedPlayer(room.roomCode, id);
    }));
    socket.on('host:skipTimer', (payload) => withHost(payload, (room) => room.skipTimer()));
    socket.on('host:pause', (payload) => withHost(payload, (room) => room.pause()));
    socket.on('host:resumePlay', (payload) => withHost(payload, (room) => room.resume()));
    socket.on('host:skipPresentation', (payload) => withHost(payload, (room) => room.skipPresentation()));
    socket.on('host:continueRound', (payload) => withHost(payload, (room) => room.continueRound(payload.round)));
    socket.on('host:playAgain', (payload) => withHost(payload, (room) => room.playAgain()));
    socket.on('host:endRoom', (payload) => {
      const room = getRoom(payload.roomCode);
      const meta = socketMeta.get(socket.id);
      if (!room || room.hostToken !== payload.hostToken || meta?.seat !== 'host') {
        socket.emit('room:error', { message: 'Host only' });
        return;
      }
      dropRoom(room);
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
          ack?.({ ok: false, message: 'Session expired' });
          return;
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

    const withPlayer = (
      fn: (room: GameRoom, playerId: string) => void,
      opts: { persistNow?: boolean; immediate?: boolean; syncOnError?: boolean } = {},
    ) => {
      const persistNow = opts.persistNow ?? true;
      const immediate = opts.immediate ?? true;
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
        if (persistNow) persist();
        else persistSoon();
        emitRoom(room, immediate);
      } catch (err) {
        if (opts.syncOnError) {
          persist();
          emitRoom(room, true);
        }
        socket.emit('room:error', { message: err instanceof Error ? err.message : 'Action failed' });
      }
    };

    socket.on('player:onboarded', () => withPlayer((room, id) => room.completeOnboarding(id)));
    socket.on('player:ready', () => withPlayer((room, id) => room.markReady(id)));
    socket.on('player:move', (payload) => withPlayer((room, id) => room.submitMove(id, payload)));
    socket.on('player:craft', (payload) => withPlayer((room, id) => room.craft(id, payload.item)));
    socket.on('player:bankTrade', (payload) => withPlayer((room, id) => {
      room.bankTrade(id, payload?.giveResource, payload?.receiveResource);
    }));
    socket.on('player:usePower', (payload) => withPlayer((room, id) => room.usePower(id, payload.item)));
    socket.on('player:accuse', (payload) => withPlayer((room, id) => room.accuse(id, payload.targetId)));
    socket.on('player:encounter', (payload) => withPlayer((room, id) => room.submitEncounter(id, payload.choice)));
    socket.on('player:poison', (payload) => withPlayer((room, id) => room.submitPoison(id, payload.targetId)));
    socket.on('player:skipPoison', () => withPlayer((room, id) => room.skipPoison(id)));
    socket.on('player:recruit', (payload) => withPlayer((room, id) => room.recruit(id, payload.targetId)));
    socket.on('player:duelRequest', (payload) => withPlayer((room, id) => room.requestDuel(id, payload.targetId)));
    socket.on('player:duelSkip', () => withPlayer((room, id) => room.skipDuelRequest(id)));
    socket.on('player:duelRespond', (payload) => withPlayer((room, id) => room.respondDuel(id, payload.accept)));
    socket.on('player:tradeOffer', (payload) => withPlayer((room, id) => {
      room.offerTrade(id, payload?.toPlayerIds ?? payload?.toPlayerId, payload?.offer, payload?.request);
    }, { syncOnError: true }));
    socket.on('player:tradeRespond', (payload) => withPlayer((room, id) => {
      if (payload?.action !== 'accept' && payload?.action !== 'decline') throw new Error('Choose accept or decline');
      if (typeof payload.offerId !== 'string' || !payload.offerId) throw new Error('No trade offer to respond to');
      room.respondTrade(id, payload.offerId, payload.action);
    }, { syncOnError: true }));
    socket.on('player:tradeCancel', (payload) => withPlayer((room, id) => {
      room.cancelTrade(id, payload?.offerId);
    }, { syncOnError: true }));
    socket.on('player:minigame', (payload) => {
      if (!rateLimit(socket.id)) {
        socket.emit('room:error', { message: 'Too many taps, slow down' });
        return;
      }
      withPlayer((room, id) => room.submitMinigame(id, payload), {
        persistNow: false,
        immediate: isImmediateMinigame(payload),
      });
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
    pruneRooms(now);
  }, 200);

  for (const room of rooms.values()) refreshJoinUrl(room);

  async function close(): Promise<void> {
    clearInterval(tickTimer);
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    if (persistDirty) persist();
    await flushSnapshots();
    for (const timer of emitTimers.values()) clearTimeout(timer);
    emitTimers.clear();
    io.close();
    await new Promise<void>((resolve, reject) => {
      httpServer.close((err) => (err ? reject(err) : resolve()));
    });
  }

  return { app, httpServer, io, rooms, close };
}
