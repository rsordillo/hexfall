import assert from 'node:assert/strict';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { io } from 'socket.io-client';

const base = process.env.HEXFALL_BASE ?? 'http://127.0.0.1:3000';
const hostKey = process.env.HEXFALL_HOST_KEY;
assert(hostKey, 'Set HEXFALL_HOST_KEY to the local test server key.');
const sockets = [];

async function connect() {
  const socket = io(base, { timeout: 3000, reconnection: false });
  const client = { socket, state: null, phases: [], deliveries: 0 };
  sockets.push(socket);
  socket.on('state:sync', (state) => {
    client.deliveries++;
    if (client.state?.public.phaseId !== state.public.phaseId) client.phases.push(state.public);
    client.state = state;
  });
  await Promise.race([
    once(socket, 'connect'),
    once(socket, 'connect_error').then(([error]) => { throw error; }),
  ]);
  return client;
}

function scope({ state: { public: { roomCode, matchId, phaseId } } }) {
  return { roomCode, matchId, phaseId };
}

async function waitFor(predicate, message) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await delay(25);
  }
  assert.fail(message);
}

const request = ({ socket }, event, payload) => socket.timeout(3000).emitWithAck(event, payload);
const phase = (client, expected) => waitFor(() => client.state?.public.phase === expected, `Expected ${expected}`);

try {
  let host = await connect();
  const anonymous = await connect();
  assert.equal((await request(anonymous, 'host:create', {})).ok, false);
  anonymous.socket.emit('host:create', { hostKey });
  await delay(60);
  assert.equal((await fetch(`${base}/api/health`).then((res) => res.json())).rooms, 0,
    'A create without an acknowledgement must not claim the room');
  const auth = await request(host, 'host:create', { hostKey });
  assert.equal(auth.ok, true);
  const { roomCode, hostToken } = auth;
  await phase(host, 'LOBBY');
  const firstLobby = scope(host);
  const roster = [];
  for (let i = 1; i <= 20; i++) {
    const client = await connect();
    const result = await request(client, 'player:join', { roomCode, name: `Player ${i}`, avatar: { type: 'emoji', value: '🦊' } });
    assert.equal(result.ok, true, result.message);
    roster.push({ client, ...result });
  }
  const blocked = once(host.socket, 'room:error');
  host.socket.emit('host:start', scope(host));
  assert.match((await blocked)[0].message, /onboarding/i);
  await Promise.all(roster.map(({ client }) => phase(client, 'LOBBY')));
  const [first, second] = roster;
  const rejected = once(first.client.socket, 'room:error');
  first.client.socket.emit('host:start', scope(first.client));
  assert.match((await rejected)[0].message, /host only/i);

  const replacement = await connect();
  const replaced = once(first.client.socket, 'session:ended');
  assert.equal((await request(replacement, 'player:join', { roomCode, playerToken: first.playerToken })).playerId, first.playerId);
  assert.deepEqual((await replaced)[0], { reason: 'replaced' });
  first.client = replacement;
  await phase(replacement, 'LOBBY');
  for (const { client } of roster) client.socket.emit('player:onboarded', scope(client));
  await waitFor(() => host.state.public.readyCount === 20, 'All 20 seats should be ready');
  host.socket.emit('host:start', scope(host));
  await phase(host, 'ROLE_REVEAL');
  await phase(second.client, 'ROLE_REVEAL');
  assert.equal(host.state.private, null);
  assert(second.client.state.private.role);
  assert(!host.state.public.players.some((p) => 'role' in p || 'resources' in p));
  assert.equal(new Set(host.state.public.players.map((p) => `${p.q},${p.r}`)).size, 12);
  const started = scope(host);
  const refreshedHost = await connect();
  assert.equal((await request(refreshedHost, 'host:resume', { roomCode, hostToken })).ok, true);
  await waitFor(() => refreshedHost.state?.public.matchId === started.matchId, 'Host should resume the current match');
  host = refreshedHost;

  await waitFor(() => host.state.public.phase === 'NEXT_ROUND_READY' && host.state.public.round === 1,
    'Role reveal should lead to first ready-up');
  const readyScope = scope(host);
  host.socket.emit('host:skipTimer', readyScope);
  host.socket.emit('host:skipTimer', readyScope);
  await phase(host, 'MOVEMENT');
  assert.equal(host.state.public.round, 1);
  await Promise.all(roster.map(({ client }) => phase(client, 'MOVEMENT')));
  const murderer = roster.find(({ client }) => client.state.private.role === 'MURDERER');
  const location = host.state.public.players.find((p) => p.id === murderer.playerId);
  const destination = host.state.public.players.find((p) => {
    const dq = p.q - location.q;
    const dr = p.r - location.r;
    return p.id !== location.id && Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) <= 1;
  });
  murderer.client.socket.emit('player:move', { ...scope(murderer.client), q: destination.q, r: destination.r });
  await phase(murderer.client, 'ENCOUNTER_DECISION');
  await phase(host, 'ENCOUNTER_DECISION');
  const before = host.deliveries;
  murderer.client.socket.emit('player:poison', { ...scope(murderer.client), targetId: destination.id });
  await waitFor(() => murderer.client.state.private.selectedPoison === destination.id, 'Actor should see private poison selection');
  murderer.client.socket.emit('player:skipPoison', scope(murderer.client));
  await waitFor(() => murderer.client.state.private.submittedPoison && !murderer.client.state.private.selectedPoison,
    'Actor should see the poison choice cleared');
  await delay(40);
  assert.equal(host.deliveries, before, 'Private poison choices must not notify other sessions');
  await phase(host, 'GAME_OVER');
  const finale = host.phases.filter((state) => state.suddenDeath && state.phase === 'ROUND_SUMMARY_AND_COLLAPSE');
  assert.deepEqual(finale.map((state) => state.players.filter((p) => p.isAlive).length), [10, 5, 3, 2, 1]);
  assert.equal(host.state.public.players.filter((p) => p.place === 1).length, 1);
  for (const warningRing of [1, 2]) assert(host.phases.some((state) => state.warningRing === warningRing));

  const finishedMatch = scope(host);
  host.socket.emit('host:playAgain', scope(host));
  await phase(host, 'LOBBY');
  assert.equal(host.state.public.roomCode, roomCode);
  assert.equal(host.state.public.readyCount, 20);
  host.socket.emit('host:start', started);
  await delay(100);
  assert.equal(host.state.public.phase, 'LOBBY', 'Prior-match action must not start a match');
  for (const oldScope of [finishedMatch, firstLobby]) {
    const staleEnd = once(host.socket, 'room:error', { signal: AbortSignal.timeout(3000) });
    host.socket.emit('host:endRoom', oldScope);
    assert.match((await staleEnd)[0].message, /changed/i, 'An old confirmation must not end the new lobby');
  }
  const ended = once(second.client.socket, 'session:ended');
  host.socket.emit('host:endRoom', scope(host));
  assert.deepEqual((await ended)[0], { reason: 'room-ended' });
  assert.equal((await request(anonymous, 'player:join', { roomCode, playerToken: second.playerToken })).ok, false);
  console.log('20-client match passed: authorization, onboarding, takeover, both collapses, five-contest finale, Play Again, and End Room.');
} finally {
  for (const socket of sockets) socket.disconnect();
}
