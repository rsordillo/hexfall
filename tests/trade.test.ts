import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { BOT_TRADE_DELAY_MS, TRADE_HISTORY_LIMIT, TRADE_OFFER_WINDOW_LIMIT, GameRoom } from '../server/src/game/stateMachine.ts';
import { createHexpulsionServer } from '../server/src/server.ts';
import type { Resources, StateSyncPayload, TradeOffer } from '../shared/types.ts';
import { makeRoom } from './helpers.ts';

const bundle = (wood = 0, food = 0, iron = 0): Resources => ({ wood, food, iron });

function livingPair(room: GameRoom) {
  const from = room.players[0]!;
  const to = room.players[1]!;
  from.resources = bundle(3, 2, 1);
  to.resources = bundle(1, 3, 2);
  return { from, to };
}

function offerOne(room: GameRoom, fromId: string, toId: string, offer: Resources, request: Resources, now = 2_000): TradeOffer {
  return room.offerTrade(fromId, toId, offer, request, now)[0]!;
}

describe('player trading', () => {
  it('creates a pending offer when both players are alive and the sender owns the resources', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const trade = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    expect(trade.status).toBe('pending');
    expect(trade.fromPlayerId).toBe(from.id);
    expect(trade.toPlayerId).toBe(to.id);
    expect(trade.toPlayerIds).toEqual([to.id]);
    expect(trade.offer).toEqual(bundle(1, 0, 0));
    expect(trade.request).toEqual(bundle(0, 1, 0));
    expect(room.toPrivateState(from.id)?.trades).toEqual([trade]);
    expect(room.toPrivateState(to.id)?.trades).toEqual([trade]);
    expect(room.toPrivateState(room.players[2]!.id)?.trades).toEqual([]);
  });

  it('rejects insufficient resources, self-trade, eliminated players, and invalid amounts', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    from.resources = bundle(1, 0, 0);

    expect(() => room.offerTrade(from.id, to.id, bundle(2, 0, 0), bundle(0, 1, 0))).toThrow(/do not have those resources/);
    expect(() => room.offerTrade(from.id, from.id, bundle(1, 0, 0), bundle(0, 1, 0))).toThrow(/yourself/);
    expect(() => room.offerTrade(from.id, to.id, bundle(0, 0, 0), bundle(0, 1, 0))).toThrow(/at least 1 resource/);
    expect(() => room.offerTrade(from.id, to.id, bundle(1, 0, 0), bundle(0, 0, 0))).toThrow(/at least 1 resource/);
    expect(() => room.offerTrade(from.id, to.id, bundle(-1, 0, 0), bundle(0, 1, 0))).toThrow(/whole numbers/);
    expect(() => room.offerTrade(from.id, to.id, { wood: 1.5, food: 0, iron: 0 }, bundle(0, 1, 0))).toThrow(/whole numbers/);

    to.isAlive = false;
    expect(() => room.offerTrade(from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0))).toThrow(/not available/);
    to.isAlive = true;
    from.isAlive = false;
    expect(() => room.offerTrade(from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0))).toThrow(/not active/);
  });

  it('replaces a sender’s previous pending outgoing offer', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const first = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    const second = offerOne(room, from.id, room.players[2]!.id, bundle(0, 1, 0), bundle(1, 0, 0), 2_100);
    expect(room.tradeOffers.find((offer) => offer.id === first.id)?.status).toBe('cancelled');
    expect(second.status).toBe('pending');
    expect(room.pendingTradesFor(from.id)).toHaveLength(1);
  });

  it('lets the first recipient accept and closes the offer for everyone else', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const casey = room.players[2]!;
    casey.resources = bundle(0, 2, 2);
    const offers = room.offerTrade(from.id, [to.id, casey.id], bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    expect(offers).toHaveLength(2);
    expect(room.pendingTradesFor(from.id)).toHaveLength(2);

    room.respondTrade(to.id, offers[0]!.id, 'accept', 2_200);
    expect(from.resources).toEqual(bundle(2, 3, 1));
    expect(to.resources).toEqual(bundle(2, 2, 2));
    expect(room.damageFeed.filter((event) => event.kind === 'trade')).toHaveLength(1);
    expect(casey.resources).toEqual(bundle(0, 2, 2));
    expect(room.tradeOffers.find((offer) => offer.id === offers[0]!.id)?.status).toBe('accepted');
    expect(room.tradeOffers.find((offer) => offer.id === offers[1]!.id)?.status).toBe('cancelled');
    expect(() => room.respondTrade(casey.id, offers[1]!.id, 'accept', 2_300)).toThrow(/No trade offer/);
  });

  it('keeps a multi-recipient offer open when one recipient declines', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const casey = room.players[2]!;
    casey.resources = bundle(0, 2, 0);
    const offers = room.offerTrade(from.id, [to.id, casey.id], bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    room.respondTrade(to.id, offers[0]!.id, 'decline', 2_100);
    expect(room.tradeOffers.find((offer) => offer.id === offers[0]!.id)?.status).toBe('declined');
    expect(room.tradeOffers.find((offer) => offer.id === offers[1]!.id)?.status).toBe('pending');
    room.respondTrade(casey.id, offers[1]!.id, 'accept', 2_200);
    expect(from.resources).toEqual(bundle(2, 3, 1));
    expect(casey.resources).toEqual(bundle(1, 1, 0));
  });

  it('atomically swaps resources when the recipient accepts', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const trade = offerOne(room, from.id, to.id, bundle(2, 0, 0), bundle(0, 1, 1), 2_000);
    room.respondTrade(to.id, trade.id, 'accept', 2_200);
    expect(from.resources).toEqual(bundle(1, 3, 2));
    expect(to.resources).toEqual(bundle(3, 2, 1));
    expect(room.tradeOffers.find((offer) => offer.id === trade.id)?.status).toBe('accepted');
    expect(room.pendingTradesFor(from.id)).toEqual([]);
    expect(room.damageFeed.filter((event) => event.kind === 'trade').map((event) => event.text)).toEqual([
      `${from.name} traded 2 Wood to ${to.name} for 1 Food and 1 Iron.`,
    ]);
    expect(room.toPublicState().damageFeed.some((event) => event.kind === 'trade')).toBe(true);
  });

  it('posts a completed trade to the live feed immediately and skips declined or failed trades', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const declined = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    room.respondTrade(to.id, declined.id, 'decline', 2_100);
    expect(room.damageFeed.filter((event) => event.kind === 'trade')).toEqual([]);

    const cancelled = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_200);
    room.cancelTrade(from.id, cancelled.id);
    expect(room.damageFeed.filter((event) => event.kind === 'trade')).toEqual([]);

    const stale = offerOne(room, from.id, to.id, bundle(2, 0, 0), bundle(0, 1, 0), 2_300);
    from.resources.wood = 1;
    expect(() => room.respondTrade(to.id, stale.id, 'accept', 2_400)).toThrow(/no longer available/);
    expect(room.damageFeed.filter((event) => event.kind === 'trade')).toEqual([]);

    from.resources = bundle(3, 2, 1);
    const accepted = offerOne(room, from.id, to.id, bundle(2, 0, 0), bundle(0, 0, 1), 2_500);
    const beforePhase = room.phase;
    room.respondTrade(to.id, accepted.id, 'accept', 2_600);
    expect(room.phase).toBe(beforePhase);
    expect(room.damageFeed.at(-1)).toMatchObject({
      kind: 'trade',
      text: `${from.name} traded 2 Wood to ${to.name} for 1 Iron.`,
    });
  });

  it('logs a bot-accepted trade on the feed when the bot answers', () => {
    const room = makeRoom(3, 7);
    const { from, to } = livingPair(room);
    to.isBot = true;
    to.resources = bundle(0, 2, 0);
    offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    expect(room.damageFeed.filter((event) => event.kind === 'trade')).toEqual([]);
    room.tick(2_000 + Math.max(400, BOT_TRADE_DELAY_MS));
    expect(room.damageFeed.filter((event) => event.kind === 'trade').map((event) => event.text)).toEqual([
      `${from.name} traded 1 Wood to ${to.name} for 1 Food.`,
    ]);
  });

  it('cancels accept when either player no longer has the required resources', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const trade = offerOne(room, from.id, to.id, bundle(2, 0, 0), bundle(0, 1, 0), 2_000);
    from.resources.wood = 1;
    expect(() => room.respondTrade(to.id, trade.id, 'accept', 2_200)).toThrow(/no longer available/);
    expect(room.tradeOffers.find((offer) => offer.id === trade.id)?.status).toBe('cancelled');
    expect(from.resources).toEqual(bundle(1, 2, 1));
    expect(to.resources).toEqual(bundle(1, 3, 2));
  });

  it('lets the recipient decline and the sender cancel', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const declined = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    room.respondTrade(to.id, declined.id, 'decline', 2_100);
    expect(room.tradeOffers.find((offer) => offer.id === declined.id)?.status).toBe('declined');
    expect(from.resources).toEqual(bundle(3, 2, 1));

    const cancelled = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_200);
    room.cancelTrade(from.id, cancelled.id);
    expect(room.tradeOffers.find((offer) => offer.id === cancelled.id)?.status).toBe('cancelled');
    expect(() => room.cancelTrade(to.id, cancelled.id)).toThrow(/No pending trade/);
  });

  it('clears pending offers when a player is eliminated or the match ends', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    const trade = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    to.isAlive = false;
    to.lives = 0;
    room.tick(2_100);
    expect(room.tradeOffers.find((offer) => offer.id === trade.id)?.status).toBe('cancelled');

    to.isAlive = true;
    to.lives = 3;
    const again = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_200);
    room.phase = 'GAME_OVER';
    room.tick(2_300);
    expect(room.tradeOffers.find((offer) => offer.id === again.id)?.status).toBe('cancelled');
  });

  it('has a bot accept a fair trade and decline a losing or unaffordable one after a short delay', () => {
    const room = makeRoom(3, 7);
    const { from, to } = livingPair(room);
    to.isBot = true;
    to.resources = bundle(0, 2, 0);

    const fair = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    room.tick(2_000 + BOT_TRADE_DELAY_MS - 50);
    expect(room.tradeOffers.find((offer) => offer.id === fair.id)?.status).toBe('pending');
    room.tick(2_000 + Math.max(400, BOT_TRADE_DELAY_MS));
    expect(room.tradeOffers.find((offer) => offer.id === fair.id)?.status).toBe('accepted');
    expect(from.resources).toEqual(bundle(2, 3, 1));
    expect(to.resources).toEqual(bundle(1, 1, 0));

    from.resources = bundle(3, 2, 1);
    to.resources = bundle(0, 2, 0);
    const greedy = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 2, 0), 6_000);
    room.tick(6_000 + Math.max(400, BOT_TRADE_DELAY_MS));
    expect(room.tradeOffers.find((offer) => offer.id === greedy.id)?.status).toBe('declined');

    from.resources = bundle(3, 2, 1);
    to.resources = bundle(0, 0, 0);
    const broke = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 10_000);
    room.tick(10_000 + Math.max(400, BOT_TRADE_DELAY_MS));
    expect(room.tradeOffers.find((offer) => offer.id === broke.id)?.status).toBe('declined');
  });

  it('bounds finished trade history and rate-limits rapid new offers', () => {
    const room = makeRoom(3);
    const { from, to } = livingPair(room);
    for (let i = 0; i < TRADE_OFFER_WINDOW_LIMIT; i++) {
      const trade = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_000 + i);
      room.cancelTrade(from.id, trade.id);
    }
    expect(() => offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 2_010)).toThrow(/slow down/);

    for (let i = 0; i < TRADE_HISTORY_LIMIT + 8; i++) {
      const trade = offerOne(room, from.id, to.id, bundle(1, 0, 0), bundle(0, 1, 0), 10_000 + i * 1_000);
      room.cancelTrade(from.id, trade.id);
    }
    expect(room.tradeOffers.filter((offer) => offer.status !== 'pending').length).toBeLessThanOrEqual(TRADE_HISTORY_LIMIT);
  });

  it('does not let a bot instantly take a multi-recipient offer meant for a human', () => {
    const room = makeRoom(3, 11);
    const { from, to } = livingPair(room);
    const bot = room.players[2]!;
    bot.isBot = true;
    bot.resources = bundle(0, 2, 0);
    const offers = room.offerTrade(from.id, [to.id, bot.id], bundle(1, 0, 0), bundle(0, 1, 0), 2_000);
    room.tick(2_000 + 900);
    expect(offers.every((offer) => room.tradeOffers.find((item) => item.id === offer.id)?.status === 'pending')).toBe(true);
    room.respondTrade(to.id, offers[0]!.id, 'accept', 2_950);
    expect(room.tradeOffers.find((offer) => offer.id === offers[0]!.id)?.status).toBe('accepted');
    expect(room.tradeOffers.find((offer) => offer.id === offers[1]!.id)?.status).toBe('cancelled');
  });
});

describe('trade sockets', () => {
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

  function waitForError(socket: Socket): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for room:error')), 3000);
      socket.once('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
  }

  it('offers, accepts, and rejects invalid trades over Socket.IO', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    const roomCode = created.roomCode!;
    const hostToken = created.hostToken!;

    async function join(name: string, emoji: string) {
      const socket = await connect(port);
      sockets.push(socket);
      const ack = await emitAck<{ ok: boolean; playerId?: string }>(socket, 'player:join', {
        roomCode,
        name,
        avatar: { type: 'emoji', value: emoji },
        ageBracket: '19-35',
      });
      socket.emit('player:onboarded');
      return { socket, playerId: ack.playerId! };
    }

    const alex = await join('Alex', '🦊');
    const blair = await join('Blair', '🐻');
    host.emit('host:start', { roomCode, hostToken });
    await waitForSync(alex.socket, (payload) => payload.public.phase === 'ROLE_REVEAL', 'match start');

    const room = server.rooms.get(roomCode)!;
    room.playerById(alex.playerId)!.resources = bundle(2, 1, 0);
    room.playerById(blair.playerId)!.resources = bundle(0, 2, 1);

    const invalid = waitForError(alex.socket);
    alex.socket.emit('player:tradeOffer', { toPlayerIds: [alex.playerId], offer: bundle(1, 0, 0), request: bundle(0, 1, 0) });
    expect(await invalid).toMatch(/yourself/);

    const incoming = waitForSync(blair.socket, (payload) => (payload.private?.trades.length ?? 0) === 1, 'incoming offer');
    alex.socket.emit('player:tradeOffer', { toPlayerIds: [blair.playerId], offer: bundle(1, 0, 0), request: bundle(0, 1, 0) });
    const offered = await incoming;
    const offerId = offered.private!.trades[0]!.id;

    const swapped = waitForSync(alex.socket, (payload) => payload.private?.resources.food === 2, 'accepted swap');
    const hostSawTrade = waitForSync(
      host,
      (payload) => payload.public.damageFeed.some((event) => event.kind === 'trade' && event.text === 'Alex traded 1 Wood to Blair for 1 Food.'),
      'host trade feed',
    );
    blair.socket.emit('player:tradeRespond', { offerId, action: 'accept' });
    const after = await swapped;
    expect(after.private?.resources).toEqual(bundle(1, 2, 0));
    expect(room.playerById(blair.playerId)!.resources).toEqual(bundle(1, 1, 1));

    const hostFeed = await hostSawTrade;
    expect(hostFeed.public.phase).toBe('ROLE_REVEAL');
    expect(hostFeed.public.damageFeed.at(-1)?.text).toBe('Alex traded 1 Wood to Blair for 1 Food.');
  });

  it('does not put a declined trade on the host feed', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    const roomCode = created.roomCode!;

    async function join(name: string, emoji: string) {
      const socket = await connect(port);
      sockets.push(socket);
      const ack = await emitAck<{ ok: boolean; playerId?: string }>(socket, 'player:join', {
        roomCode,
        name,
        avatar: { type: 'emoji', value: emoji },
        ageBracket: '19-35',
      });
      socket.emit('player:onboarded');
      return { socket, playerId: ack.playerId! };
    }

    const alex = await join('Alex', '🦊');
    const blair = await join('Blair', '🐻');
    host.emit('host:start', { roomCode, hostToken: created.hostToken });
    await waitForSync(alex.socket, (payload) => payload.public.phase === 'ROLE_REVEAL', 'match start');

    const room = server.rooms.get(roomCode)!;
    room.playerById(alex.playerId)!.resources = bundle(2, 1, 0);
    room.playerById(blair.playerId)!.resources = bundle(0, 2, 1);

    const incoming = waitForSync(blair.socket, (payload) => (payload.private?.trades.length ?? 0) === 1, 'incoming offer');
    alex.socket.emit('player:tradeOffer', { toPlayerIds: [blair.playerId], offer: bundle(1, 0, 0), request: bundle(0, 1, 0) });
    const offered = await incoming;

    const declined = waitForSync(blair.socket, (payload) => (payload.private?.trades.length ?? 0) === 0, 'declined offer');
    const hostAfterDecline = waitForSync(
      host,
      (payload) => payload.public.phase === 'ROLE_REVEAL' && (room.pendingTradesFor(blair.playerId).length === 0),
      'host decline sync',
    );
    blair.socket.emit('player:tradeRespond', { offerId: offered.private!.trades[0]!.id, action: 'decline' });
    await declined;
    const afterDecline = await hostAfterDecline;
    expect(afterDecline.public.damageFeed.some((event) => event.kind === 'trade')).toBe(false);
    expect(room.damageFeed.some((event) => event.kind === 'trade')).toBe(false);
  });

  it('broadcasts a cancelled offer when accept fails because resources are gone', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    const roomCode = created.roomCode!;

    async function join(name: string, emoji: string) {
      const socket = await connect(port);
      sockets.push(socket);
      const ack = await emitAck<{ ok: boolean; playerId?: string }>(socket, 'player:join', {
        roomCode,
        name,
        avatar: { type: 'emoji', value: emoji },
        ageBracket: '19-35',
      });
      socket.emit('player:onboarded');
      return { socket, playerId: ack.playerId! };
    }

    const alex = await join('Alex', '🦊');
    const blair = await join('Blair', '🐻');
    host.emit('host:start', { roomCode, hostToken: created.hostToken });
    await waitForSync(alex.socket, (payload) => payload.public.phase === 'ROLE_REVEAL', 'match start');

    const room = server.rooms.get(roomCode)!;
    room.playerById(alex.playerId)!.resources = bundle(2, 1, 0);
    room.playerById(blair.playerId)!.resources = bundle(0, 2, 1);

    const incoming = waitForSync(blair.socket, (payload) => (payload.private?.trades.length ?? 0) === 1, 'incoming offer');
    alex.socket.emit('player:tradeOffer', { toPlayerIds: [blair.playerId], offer: bundle(1, 0, 0), request: bundle(0, 1, 0) });
    const offered = await incoming;
    room.playerById(alex.playerId)!.resources.wood = 0;

    const cleared = waitForSync(alex.socket, (payload) => (payload.private?.trades.length ?? 0) === 0, 'cancelled offer');
    const failed = waitForError(blair.socket);
    blair.socket.emit('player:tradeRespond', { offerId: offered.private!.trades[0]!.id, action: 'accept' });
    expect(await failed).toMatch(/no longer available/);
    await cleared;
    expect(room.damageFeed.some((event) => event.kind === 'trade')).toBe(false);
  });
});
