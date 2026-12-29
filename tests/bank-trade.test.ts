import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import {
  BANK_TRADE_GIVE,
  bankTradeDisabledReason,
  bankTradeGiveOptions,
  bankTradeNeedMessage,
} from '../shared/gameRules.ts';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { createHexpulsionServer } from '../server/src/server.ts';
import type { Resources, StateSyncPayload } from '../shared/types.ts';
import { hexDistance, legalMovesFor } from '../server/src/game/mapGen.ts';
import { makeRoom, readyAll } from './helpers.ts';

const bundle = (wood = 0, food = 0, iron = 0): Resources => ({ wood, food, iron });

function movementRoom(seed = 31): GameRoom {
  const room = makeRoom(2, seed);
  readyAll(room);
  expect(room.phase).toBe('MOVEMENT');
  return room;
}

describe('3:1 bank trade helpers', () => {
  it('lists only resources the player can give and explains when none qualify', () => {
    expect(BANK_TRADE_GIVE).toBe(3);
    expect(bankTradeGiveOptions(bundle(3, 2, 0))).toEqual(['wood']);
    expect(bankTradeGiveOptions(bundle(3, 4, 3))).toEqual(['wood', 'food', 'iron']);
    expect(bankTradeGiveOptions(bundle(2, 2, 2))).toEqual([]);
    expect(bankTradeDisabledReason(bundle(2, 2, 2))).toBe('Need 3 of one resource');
    expect(bankTradeDisabledReason(bundle(3, 0, 0))).toBeNull();
    expect(bankTradeNeedMessage('iron')).toBe('Need 3 Iron');
  });
});

describe('3:1 bank trade', () => {
  it('deducts 3 of the given resource and adds 1 of the received resource', () => {
    const room = movementRoom();
    const player = room.players[0]!;
    player.resources = bundle(4, 1, 0);
    room.bankTrade(player.id, 'wood', 'iron');
    expect(player.resources).toEqual(bundle(1, 1, 1));
    expect(room.toPrivateState(player.id)?.resources).toEqual(bundle(1, 1, 1));
    expect(room.takeTradeNotices()).toEqual([
      { playerIds: [player.id], message: 'Traded 3 Wood for 1 Iron' },
    ]);
    expect(room.damageFeed.filter((event) => event.kind === 'trade').map((event) => event.text)).toEqual([
      `${player.name} traded 3 Wood to the Bank for 1 Iron.`,
    ]);
    expect(room.toPublicState().damageFeed.at(-1)?.text).toBe(`${player.name} traded 3 Wood to the Bank for 1 Iron.`);
  });

  it('does not post failed bank trades to the feed', () => {
    const room = movementRoom(36);
    const player = room.players[0]!;
    player.resources = bundle(2, 3, 1);
    expect(() => room.bankTrade(player.id, 'wood', 'iron')).toThrow(/Need 3 Wood/);
    expect(() => room.bankTrade(player.id, 'food', 'food')).toThrow(/different resources/);
    expect(room.damageFeed.filter((event) => event.kind === 'trade')).toEqual([]);
  });

  it('disarms Double Move when a bank trade spends the resources that paid for it', () => {
    const room = movementRoom(34);
    const player = room.players[0]!;
    player.resources = bundle(3, 1, 1);
    room.usePower(player.id, 'doubleMove');
    expect(player.doubleMoveArmed).toBe(true);
    room.bankTrade(player.id, 'wood', 'food');
    expect(player.resources).toEqual(bundle(0, 2, 1));
    expect(player.doubleMoveArmed).toBe(false);
    expect(room.toPrivateState(player.id)?.doubleMoveArmed).toBe(false);

    player.resources = bundle(4, 1, 1);
    room.usePower(player.id, 'doubleMove');
    room.bankTrade(player.id, 'wood', 'food');
    expect(player.resources).toEqual(bundle(1, 2, 1));
    expect(player.doubleMoveArmed).toBe(true);
  });

  it('clears a locked two-hex move when a bank trade makes Double Move unaffordable', () => {
    const room = movementRoom(35);
    const player = room.players[0]!;
    const other = room.players[1]!;
    player.resources = bundle(3, 1, 1);
    room.usePower(player.id, 'doubleMove');
    const far = legalMovesFor({ q: player.q, r: player.r }, room.map, 2)
      .find((hex) => hexDistance(hex, { q: player.q, r: player.r }) === 2)!;
    room.submitMove(player.id, far, 3_000);
    expect(player.pendingMove).toEqual(far);
    expect(room.toPrivateState(player.id)?.submittedMove).toBe(true);

    room.bankTrade(player.id, 'wood', 'food');
    expect(player.doubleMoveArmed).toBe(false);
    expect(player.pendingMove).toBeNull();
    expect(room.toPrivateState(player.id)?.submittedMove).toBe(false);
    expect(room.phase).toBe('MOVEMENT');

    room.submitMove(other.id, { q: other.q, r: other.r }, 3_100);
    expect(room.phase).toBe('MOVEMENT');
    room.submitMove(player.id, { q: player.q, r: player.r }, 3_200);
    expect(room.phase).not.toBe('MOVEMENT');
    expect(player.q).toBe(player.prevQ);
    expect(player.r).toBe(player.prevR);
  });

  it('lets the player craft immediately with the received resource', () => {
    const room = movementRoom(32);
    const player = room.players[0]!;
    player.resources = bundle(5, 1, 0);
    player.lives = 3;
    expect(room.toPrivateState(player.id)?.prompt.canCraftShield).toBe(false);
    room.bankTrade(player.id, 'wood', 'iron');
    expect(player.resources).toEqual(bundle(2, 1, 1));
    expect(room.toPrivateState(player.id)?.prompt.canCraftShield).toBe(true);
    room.craft(player.id, 'shield');
    expect(player.shields).toBe(1);
    expect(player.resources).toEqual(bundle(0, 0, 0));
  });

  it('rejects short stacks, same-resource trades, invalid names, dead players, and other phases', () => {
    const room = movementRoom(33);
    const player = room.players[0]!;
    player.resources = bundle(2, 3, 1);

    expect(() => room.bankTrade(player.id, 'wood', 'iron')).toThrow(/Need 3 Wood/);
    expect(() => room.bankTrade(player.id, 'food', 'food')).toThrow(/different resources/);
    expect(() => room.bankTrade(player.id, 'gold', 'iron')).toThrow(/valid resource to give/);
    expect(() => room.bankTrade(player.id, 'food', 'stone')).toThrow(/valid resource to receive/);
    expect(() => room.bankTrade(player.id, 1, 'iron')).toThrow(/valid resource to give/);
    expect(player.resources).toEqual(bundle(2, 3, 1));

    player.isAlive = false;
    expect(() => room.bankTrade(player.id, 'food', 'wood')).toThrow(/not active/);
    player.isAlive = true;

    room.phase = 'ROLE_REVEAL';
    expect(() => room.bankTrade(player.id, 'food', 'wood')).toThrow(/Movement/);
    room.phase = 'MINIGAMES_AND_BOXES';
    expect(() => room.bankTrade(player.id, 'food', 'wood')).toThrow(/Movement/);
    room.phase = 'LOBBY';
    expect(() => room.bankTrade(player.id, 'food', 'wood')).toThrow(/Movement/);
    room.phase = 'GAME_OVER';
    expect(() => room.bankTrade(player.id, 'food', 'wood')).toThrow(/Movement/);
    expect(player.resources).toEqual(bundle(2, 3, 1));
  });
});

describe('bank trade sockets', () => {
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

  function waitForToast(socket: Socket): Promise<string> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timed out waiting for toast')), 3000);
      socket.once('toast', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
  }

  async function startMatch() {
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
    return { server, roomCode, host, hostToken, alex, blair };
  }

  it('trades over Socket.IO, broadcasts the new counts, and then allows crafting', async () => {
    const { server, roomCode, host, hostToken, alex, blair } = await startMatch();
    const room = server.rooms.get(roomCode)!;
    room.playerById(alex.playerId)!.resources = bundle(5, 1, 0);

    const blocked = waitForError(alex.socket);
    alex.socket.emit('player:bankTrade', { giveResource: 'wood', receiveResource: 'iron' });
    expect(await blocked).toMatch(/Movement/);
    expect(room.damageFeed.some((event) => event.kind === 'trade')).toBe(false);

    alex.socket.emit('player:ready');
    blair.socket.emit('player:ready');
    await waitForSync(alex.socket, (payload) => payload.public.allReadyCountdown, 'ready countdown');
    host.emit('host:skipTimer', { roomCode, hostToken });
    await waitForSync(alex.socket, (payload) => payload.public.phase === 'MOVEMENT', 'movement');
    room.playerById(alex.playerId)!.resources = bundle(5, 1, 0);

    const toasted = waitForToast(alex.socket);
    const traded = waitForSync(
      alex.socket,
      (payload) => payload.private?.resources.wood === 2 && payload.private?.resources.iron === 1,
      'bank trade',
    );
    const hostSawTrade = waitForSync(
      host,
      (payload) => payload.public.damageFeed.some((event) => (
        event.kind === 'trade' && event.text === 'Alex traded 3 Wood to the Bank for 1 Iron.'
      )),
      'host bank trade feed',
    );
    alex.socket.emit('player:bankTrade', { giveResource: 'wood', receiveResource: 'iron' });
    const afterTrade = await traded;
    expect(afterTrade.private?.resources).toEqual(bundle(2, 1, 1));
    expect(await toasted).toBe('Traded 3 Wood for 1 Iron');
    expect(afterTrade.private?.prompt.canCraftShield).toBe(true);
    expect(afterTrade.public.phase).toBe('MOVEMENT');
    expect(afterTrade.public.damageFeed.some((event) => (
      event.kind === 'trade' && event.text === 'Alex traded 3 Wood to the Bank for 1 Iron.'
    ))).toBe(true);
    const hostFeed = await hostSawTrade;
    expect(hostFeed.public.phase).toBe('MOVEMENT');
    expect(hostFeed.public.damageFeed.at(-1)?.text).toBe('Alex traded 3 Wood to the Bank for 1 Iron.');

    const crafted = waitForSync(alex.socket, (payload) => (payload.public.players.find((p) => p.id === alex.playerId)?.shields ?? 0) === 1, 'craft after trade');
    alex.socket.emit('player:craft', { item: 'shield' });
    const afterCraft = await crafted;
    expect(afterCraft.private?.resources).toEqual(bundle(0, 0, 0));
  });

  it('rejects invalid bank trades over Socket.IO', async () => {
    const { server, roomCode, host, hostToken, alex, blair } = await startMatch();
    alex.socket.emit('player:ready');
    blair.socket.emit('player:ready');
    await waitForSync(alex.socket, (payload) => payload.public.allReadyCountdown, 'ready countdown');
    host.emit('host:skipTimer', { roomCode, hostToken });
    await waitForSync(alex.socket, (payload) => payload.public.phase === 'MOVEMENT', 'movement');

    const room = server.rooms.get(roomCode)!;
    room.playerById(alex.playerId)!.resources = bundle(2, 1, 0);

    const short = waitForError(alex.socket);
    alex.socket.emit('player:bankTrade', { giveResource: 'wood', receiveResource: 'food' });
    expect(await short).toMatch(/Need 3 Wood/);

    room.playerById(alex.playerId)!.resources = bundle(3, 1, 0);
    const same = waitForError(alex.socket);
    alex.socket.emit('player:bankTrade', { giveResource: 'wood', receiveResource: 'wood' });
    expect(await same).toMatch(/different resources/);

    const invalid = waitForError(alex.socket);
    alex.socket.emit('player:bankTrade', { giveResource: 'gold', receiveResource: 'iron' });
    expect(await invalid).toMatch(/valid resource to give/);

    room.playerById(alex.playerId)!.isAlive = false;
    const dead = waitForError(alex.socket);
    alex.socket.emit('player:bankTrade', { giveResource: 'wood', receiveResource: 'iron' });
    expect(await dead).toMatch(/not active/);
    expect(room.playerById(alex.playerId)!.resources).toEqual(bundle(3, 1, 0));
    expect(room.damageFeed.some((event) => event.kind === 'trade')).toBe(false);
  });
});
