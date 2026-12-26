import express from 'express';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { Server, type Socket } from 'socket.io';
import type { PhaseScope } from '../../shared/types.ts';
import { generateRoomCode, GameRoom } from './game/stateMachine.ts';
import { joinUrlForRoom, listLanCandidates, parseJoinOrigin, publicJoinOrigin, resolveJoinBaseUrl } from './network.ts';
import type { ClientToServerEvents, ServerToClientEvents } from './types/events.ts';

const PORT = Number(process.env.PORT ?? 3000);
const TEST_MODE = process.env.HEXFALL_DEV === '1' || process.argv.includes('--dev');
const publicOrigin = publicJoinOrigin();
const bindAddress = process.env.BIND_ADDRESS || (publicOrigin ? '127.0.0.1' : '0.0.0.0');
const configuredHostKey = process.env.HEXFALL_HOST_KEY;
const hostKey = Buffer.from(configuredHostKey || randomUUID());
const WEB_DIST = fileURLToPath(new URL('../../web/dist/', import.meta.url));
const lanCandidates = listLanCandidates().map((c) => c.address);
const origins = new Set([
  `http://localhost:${PORT}`,
  `http://127.0.0.1:${PORT}`,
  ...(publicOrigin ? [publicOrigin] : lanCandidates.map((address) => `http://${address}:${PORT}`)),
  ...(TEST_MODE ? ['http://localhost:5173', 'http://127.0.0.1:5173'] : []),
]);

type Session = { roomCode: string; seat: 'host' | 'player'; playerId?: string };
type SocketData = { session?: Session };
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const app = express();
const httpServer = createServer(app);
const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(httpServer, {
  maxHttpBufferSize: 4096,
  allowRequest: (req, allow) => {
    const origin = req.headers.origin;
    allow(null, !origin || origins.has(origin) || origin === room?.joinUrlOverride);
  },
});

let room: GameRoom | null = null;
const usedCodes = new Set<string>();
const joinAttempts = new Map<string, { count: number; until: number }>();
const endedMessage = 'Room ended. Ask the host for a new code.';

function message(error: unknown): string {
  return error instanceof Error ? error.message : 'Action failed';
}

function canAttempt(socket: GameSocket): boolean {
  const key = socket.conn.remoteAddress;
  const now = Date.now();
  const bucket = joinAttempts.get(key);
  if (!bucket || now >= bucket.until) {
    joinAttempts.set(key, { count: 1, until: now + 10_000 });
    return true;
  }
  return ++bucket.count <= 80;
}

function endSession(socket: GameSocket, reason: 'room-ended' | 'replaced' | 'kicked'): void {
  delete socket.data.session;
  socket.emit('session:ended', { reason });
  if (reason === 'replaced') socket.disconnect();
}

function attach(socket: GameSocket, session: Session): void {
  for (const other of io.sockets.sockets.values()) {
    const old = other.data.session;
    if (other !== socket && old?.roomCode === session.roomCode && old.seat === session.seat &&
      old.playerId === session.playerId) {
      endSession(other, 'replaced');
    }
  }
  socket.data.session = session;
}

function emitRoom(current: GameRoom): void {
  const now = Date.now();
  for (const socket of io.sockets.sockets.values()) {
    const session = socket.data.session;
    if (session?.roomCode !== current.roomCode) continue;
    if (session.playerId) {
      const player = current.playerById(session.playerId);
      if (!player || player.kicked) {
        endSession(socket, 'kicked');
        continue;
      }
    }
    socket.emit('state:sync', current.syncFor(session.playerId ?? null, session.seat === 'host', now));
  }
}

function updateJoinUrl(current: GameRoom): void {
  current.joinUrl = joinUrlForRoom(resolveJoinBaseUrl(PORT, current.joinUrlOverride), current.roomCode);
}

app.get('/api/health', (_req, res) => res.json({ ok: true, rooms: room ? 1 : 0 }));
app.get('/', (req, res, next) => {
  const code = typeof req.query.room === 'string' ? req.query.room.trim().toUpperCase() : '';
  if (/^[A-Z0-9]{4}$/.test(code)) res.redirect(302, `/join/${code}`);
  else next();
});
app.use(express.static(WEB_DIST));
app.use((req, res, next) => {
  if ((req.method !== 'GET' && req.method !== 'HEAD') || /^\/(?:api|socket\.io)(?:\/|$)/.test(req.path)) {
    next();
    return;
  }
  res.sendFile('index.html', { root: WEB_DIST }, (err) => {
    if (err) res.status(503).send('Hexfall frontend is not built yet. Run npm start.');
  });
});

io.on('connection', (socket) => {
  let packetCount = 0;
  let packetWindow = 0;
  socket.use((_packet, next) => {
    const now = Date.now();
    if (now >= packetWindow) {
      packetWindow = now + 1_000;
      packetCount = 0;
    }
    if (++packetCount <= 30) next();
    else if (packetCount === 31) socket.emit('room:error', { message: 'Too many actions. Try again in a second.' });
  });

  socket.on('host:create', (payload, ack) => {
    if (typeof ack !== 'function') return;
    const key = typeof payload?.hostKey === 'string' ? Buffer.from(payload.hostKey) : Buffer.alloc(0);
    if (!canAttempt(socket) || key.length !== hostKey.length || !timingSafeEqual(key, hostKey)) {
      ack({ ok: false, message: 'Enter the host key from the server console or settings.' });
      return;
    }
    if (socket.data.session?.seat === 'player') {
      ack({ ok: false, message: 'Open the host screen in a separate tab.' });
      return;
    }
    if (!room) {
      const roomCode = generateRoomCode(usedCodes);
      usedCodes.add(roomCode);
      room = new GameRoom({ roomCode, minPlayers: TEST_MODE ? 2 : undefined });
      room.lanCandidates = publicOrigin ? [] : lanCandidates;
      updateJoinUrl(room);
    }
    attach(socket, { roomCode: room.roomCode, seat: 'host' });
    ack({ ok: true, roomCode: room.roomCode, hostToken: room.hostToken });
    emitRoom(room);
  });

  socket.on('host:resume', (payload, ack) => {
    if (typeof ack !== 'function') return;
    if (!canAttempt(socket) || !room || payload?.roomCode !== room.roomCode || payload.hostToken !== room.hostToken ||
      socket.data.session?.seat === 'player') {
      ack({ ok: false, message: 'Host session ended. Enter the host key to continue.' });
      return;
    }
    attach(socket, { roomCode: room.roomCode, seat: 'host' });
    ack({ ok: true, roomCode: room.roomCode, hostToken: room.hostToken });
    emitRoom(room);
  });

  socket.on('player:join', (payload, ack) => {
    if (typeof ack !== 'function') return;
    try {
      if (!canAttempt(socket)) throw new Error('Too many join attempts. Try again shortly.');
      if (!room || payload?.roomCode !== room.roomCode) {
        throw new Error(payload?.playerToken ? endedMessage : 'Room not found. Check the code.');
      }
      const existing = socket.data.session;
      const reconnecting = typeof payload.playerToken === 'string' ? room.playerByToken(payload.playerToken) : null;
      if ('playerToken' in payload && !reconnecting) throw new Error(endedMessage);
      if (existing && (!reconnecting || existing.playerId !== reconnecting.id)) throw new Error('Already joined');
      const player = reconnecting ? room.reconnect(reconnecting.token) :
        'name' in payload ? room.addPlayer(payload.name, payload.avatar) : null;
      if (!player) throw new Error('Provide a name and avatar to join');
      attach(socket, { roomCode: room.roomCode, seat: 'player', playerId: player.id });
      ack({ ok: true, playerToken: player.token, playerId: player.id, roomCode: room.roomCode });
      emitRoom(room);
    } catch (error) {
      ack({ ok: false, message: message(error) });
    }
  });

  function withSession(seat: Session['seat'], scope: PhaseScope | undefined, act: (current: GameRoom, id: string) => void,
    { privateChoice = false, matchOnly = false } = {}): void {
    const current = room;
    const session = socket.data.session;
    if (!current || session?.seat !== seat || session.roomCode !== current.roomCode) {
      socket.emit('room:error', { message: seat === 'host' ? 'Host only' : 'Join a room first' });
      return;
    }
    if (matchOnly) {
      if (!current.matchesMatch(scope)) {
        socket.emit('room:error', { message: 'The room or match changed. Confirm again to end it.' });
        return;
      }
    } else if (!current.matchesPhase(scope)) return;
    try {
      act(current, session.playerId ?? '');
      if (room !== current) return;
      if (privateChoice && current.phaseId === scope?.phaseId) {
        socket.emit('state:sync', current.syncFor(session.playerId ?? null, false));
      } else {
        emitRoom(current);
      }
    } catch (error) {
      socket.emit('room:error', { message: message(error) });
    }
  }

  socket.on('host:start', (scope) => withSession('host', scope, (r) => r.startGame()));
  socket.on('host:skipTimer', (scope) => withSession('host', scope, (r) => r.skipTimer()));
  socket.on('host:playAgain', (scope) => withSession('host', scope, (r) => r.playAgain()));
  socket.on('host:kick', (scope) => withSession('host', scope, (r) => r.kickPlayer(scope.playerId)));
  socket.on('host:kickAfk', (scope) => withSession('host', scope, (r) => r.kickAfk()));
  socket.on('host:fillBots', (scope) => withSession('host', scope, (r) => {
    if (TEST_MODE) r.fillBots();
  }));
  socket.on('host:setJoinUrl', (scope) => withSession('host', scope, (r) => {
    r.setJoinUrlOverride(scope.joinUrl === null ? null : parseJoinOrigin(scope.joinUrl));
    updateJoinUrl(r);
  }));
  socket.on('host:endRoom', (scope) => withSession('host', scope, (r) => {
    room = null;
    for (const connection of io.sockets.sockets.values()) {
      if (connection.data.session?.roomCode === r.roomCode) endSession(connection, 'room-ended');
    }
  }, { matchOnly: true }));
  socket.on('player:onboarded', (scope) => withSession('player', scope, (r, id) => r.completeOnboarding(id)));
  socket.on('player:ready', (scope) => withSession('player', scope, (r, id) => r.markReady(id)));
  const choose = (scope: PhaseScope, act: (r: GameRoom, id: string) => void) =>
    withSession('player', scope, act, { privateChoice: true });
  socket.on('player:move', (scope) => choose(scope, (r, id) => r.submitMove(id, scope)));
  socket.on('player:craft', (scope) => choose(scope, (r, id) => r.craft(id, scope.item)));
  socket.on('player:accuse', (scope) => choose(scope, (r, id) => r.accuse(id, scope.targetId)));
  socket.on('player:mystery', (scope) => choose(scope, (r, id) => r.submitMystery(id, scope.choice)));
  socket.on('player:encounter', (scope) => choose(scope, (r, id) => r.submitEncounter(id, scope.choice)));
  socket.on('player:poison', (scope) => choose(scope, (r, id) => r.submitPoison(id, scope.targetId)));
  socket.on('player:skipPoison', (scope) => choose(scope, (r, id) => r.skipPoison(id)));
  socket.on('player:minigame', (scope) => choose(scope, (r, id) => r.submitMinigame(id, scope)));

  socket.on('disconnect', () => {
    const session = socket.data.session;
    const current = room;
    if (session?.playerId && current && current.roomCode === session.roomCode) {
      current.markDisconnected(session.playerId);
      emitRoom(current);
    }
  });
});

setInterval(() => {
  if (room?.tick()) emitRoom(room);
  const now = Date.now();
  for (const [key, bucket] of joinAttempts) if (now >= bucket.until) joinAttempts.delete(key);
}, 100);

httpServer.listen(PORT, bindAddress, () => {
  console.log(`Hexfall listening on ${bindAddress}:${PORT} (join: ${resolveJoinBaseUrl(PORT)})`);
  if (!configuredHostKey) console.log(`Host key (enter on /host): ${hostKey.toString()}`);
});
