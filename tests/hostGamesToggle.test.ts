import { afterEach, describe, expect, it } from 'vitest';
import { io, type Socket } from 'socket.io-client';
import type { AddressInfo } from 'node:net';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import {
  BRAWL_MINI_GAME_KINDS,
  brawlMiniGameKinds,
  DUEL_MINI_GAME_KINDS,
  duelMiniGameKinds,
  SOLO_MINI_GAME_KINDS,
  soloMiniGameKinds,
} from '../server/src/game/miniGameRotation.ts';
import { createHexpulsionServer } from '../server/src/server.ts';
import { GAME_TITLES } from '../shared/gameRules.ts';
import {
  HOST_MINI_GAME_KINDS,
  MINI_GAME_CATALOG,
  miniGameCatalogEntry,
} from '../shared/miniGameCatalog.ts';
import type { MiniGameKind, StateSyncPayload } from '../shared/types.ts';
import { readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

const emoji = (value: string) => ({ type: 'emoji' as const, value });

function lobbyRoom(playerCount = 2, seed = 11): GameRoom {
  const room = new GameRoom({ roomCode: 'GAME', seed, timerScale: 1, presentationPacing: false });
  const names = ['Alex', 'Blair', 'Casey', 'Drew'];
  const faces = ['🦊', '🐻', '🐼', '🦁'];
  for (let i = 0; i < playerCount; i++) {
    const player = room.addPlayer(names[i]!, emoji(faces[i]!), '19-35');
    room.completeOnboarding(player.id);
  }
  return room;
}

describe('mini-game catalog', () => {
  it('gives every rotation-pool kind a title and a 1-line description', () => {
    const poolKinds = new Set<MiniGameKind>([
      ...SOLO_MINI_GAME_KINDS,
      ...DUEL_MINI_GAME_KINDS,
      ...BRAWL_MINI_GAME_KINDS,
      'trivia',
    ]);
    for (const kind of poolKinds) {
      const entry = miniGameCatalogEntry(kind);
      expect(entry.kind).toBe(kind);
      expect(entry.title.trim().length).toBeGreaterThan(0);
      expect(entry.description.trim().length).toBeGreaterThan(0);
      expect(entry.description.length).toBeLessThanOrEqual(85);
      expect(MINI_GAME_CATALOG[kind]).toEqual(entry);
    }
    for (const kind of HOST_MINI_GAME_KINDS) {
      expect(MINI_GAME_CATALOG[kind]?.title).toBeTruthy();
    }
    expect(GAME_TITLES.wordle).toBe('Four Letter Dash');
    expect(GAME_TITLES.pointless).toBe('Obscure');
    expect(GAME_TITLES.connect_four).toBe('Four in a Row');
    expect(GAME_TITLES.split_or_steal).toBe('Trust or Trick');
    expect(MINI_GAME_CATALOG.wordle.title).toBe(GAME_TITLES.wordle);
    expect(MINI_GAME_CATALOG.pointless.title).toBe(GAME_TITLES.pointless);
    expect(MINI_GAME_CATALOG.connect_four.title).toBe(GAME_TITLES.connect_four);
    expect(MINI_GAME_CATALOG.split_or_steal.title).toBe(GAME_TITLES.split_or_steal);
  });
});

describe('host mini-game toggles', () => {
  it('defaults to every game enabled with an empty disabled list', () => {
    const room = lobbyRoom();
    expect(room.disabledMiniGames).toEqual([]);
    expect(room.toPublicState().disabledMiniGames).toEqual([]);
    expect(room.includeTrivia).toBe(true);
    expect(room.liveMiniGamePools().duel).toEqual(duelMiniGameKinds(true));
    expect(room.liveMiniGamePools().brawl).toEqual(brawlMiniGameKinds(true));
    expect(room.liveMiniGamePools().solo).toEqual(soloMiniGameKinds(true));
    expect(room.liveMiniGamePools().duel).toEqual(expect.arrayContaining(['hex_snipe', 'wordle', 'pointless']));
    expect(room.liveMiniGamePools().brawl).toEqual(expect.arrayContaining(['cut_the_wire', 'wordle', 'pointless']));
    expect(HOST_MINI_GAME_KINDS).toEqual(expect.arrayContaining(['cut_the_wire', 'hex_snipe', 'wordle', 'pointless']));
  });

  it('lets the host turn the new mini-games off and keeps them out of rotation', () => {
    const room = lobbyRoom();
    room.toggleMiniGame('cut_the_wire', false);
    room.toggleMiniGame('hex_snipe', false);
    room.toggleMiniGame('wordle', false);
    room.toggleMiniGame('pointless', false);
    expect(room.liveMiniGamePools().brawl).not.toContain('cut_the_wire');
    expect(room.liveMiniGamePools().duel).not.toContain('hex_snipe');
    expect(room.liveMiniGamePools().duel).not.toContain('wordle');
    expect(room.liveMiniGamePools().brawl).not.toContain('wordle');
    expect(room.liveMiniGamePools().duel).not.toContain('pointless');
    expect(room.liveMiniGamePools().brawl).not.toContain('pointless');
  });

  it('excludes a toggled-off game from Solo, Duel, and Brawl pools', () => {
    const room = lobbyRoom();
    room.toggleMiniGame('hex_tap', false);
    expect(room.disabledMiniGames).toEqual(['hex_tap']);
    expect(room.liveMiniGamePools().solo).not.toContain('hex_tap');
    expect(room.liveMiniGamePools().duel).not.toContain('hex_tap');
    expect(room.liveMiniGamePools().brawl).not.toContain('hex_tap');
    expect(soloMiniGameKinds(false, ['hex_tap'])).not.toContain('hex_tap');
    expect(duelMiniGameKinds(false, ['hex_tap'])).not.toContain('hex_tap');
    expect(brawlMiniGameKinds(false, ['hex_tap'])).not.toContain('hex_tap');
  });

  it('never picks a disabled game for Solo, Duel, or Brawl', () => {
    const kinds: MiniGameKind[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const duel = lobbyRoom(2, seed + 40);
      duel.toggleMiniGame('tic_tac_toe', false);
      duel.toggleMiniGame('connect_four', false);
      duel.toggleMiniGame('speed_tap', false);
      duel.toggleMiniGame('hot_potato', false);
      duel.startGame(1_000);
      for (const hex of duel.map) {
        hex.tile = 'wood';
        hex.revealed = true;
      }
      readyAll(duel);
      duel.placePlayer(duel.players[0]!.id, 0, 0);
      duel.placePlayer(duel.players[1]!.id, 0, 0);
      stayAll(duel);
      skipSolos(duel);
      duel.submitEncounter(duel.players[0]!.id, 'fight');
      duel.submitEncounter(duel.players[1]!.id, 'fight');
      resolveEncountersPeacefully(duel);
      kinds.push(...duel.miniGames.map((game) => game.kind));

      const brawl = lobbyRoom(3, seed + 90);
      brawl.toggleMiniGame('hot_potato', false);
      brawl.toggleMiniGame('speed_tap', false);
      brawl.startGame(1_000);
      for (const hex of brawl.map) {
        hex.tile = 'wood';
        hex.revealed = true;
      }
      readyAll(brawl);
      for (const player of brawl.players) brawl.placePlayer(player.id, 0, 0);
      stayAll(brawl);
      skipSolos(brawl);
      resolveEncountersPeacefully(brawl);
      kinds.push(...brawl.miniGames.map((game) => game.kind));
    }
    expect(kinds.length).toBeGreaterThan(30);
    expect(kinds).not.toContain('tic_tac_toe');
    expect(kinds).not.toContain('connect_four');
    expect(kinds).not.toContain('hot_potato');
    expect(kinds).not.toContain('speed_tap');

    const solo = lobbyRoom();
    solo.toggleMiniGame('blind', false);
    solo.toggleMiniGame('precision', false);
    expect(solo.liveMiniGamePools().solo).not.toContain('blind');
    expect(solo.liveMiniGamePools().solo).not.toContain('precision');
  });

  it('falls back to the unfiltered pool if every game is somehow disabled', () => {
    expect(duelMiniGameKinds(false, [...DUEL_MINI_GAME_KINDS])).toEqual(DUEL_MINI_GAME_KINDS);
    expect(brawlMiniGameKinds(false, [...BRAWL_MINI_GAME_KINDS])).toEqual(BRAWL_MINI_GAME_KINDS);
    expect(soloMiniGameKinds(false, [...SOLO_MINI_GAME_KINDS])).toEqual(SOLO_MINI_GAME_KINDS);
  });

  it('keeps at least one Duel game and one Brawl game enabled', () => {
    const room = lobbyRoom();
    for (const kind of DUEL_MINI_GAME_KINDS) {
      if (room.liveMiniGamePools().duel.length <= 1) break;
      try { room.toggleMiniGame(kind, false); } catch { /* last required game */ }
    }
    expect(room.liveMiniGamePools().duel.length).toBeGreaterThanOrEqual(1);
    const lastDuel = room.liveMiniGamePools().duel[0]!;
    expect(() => room.toggleMiniGame(lastDuel, false)).toThrow(/Duel game and one Brawl game/);

    const brawlRoom = lobbyRoom(3, 19);
    for (const kind of BRAWL_MINI_GAME_KINDS) {
      if (brawlRoom.liveMiniGamePools().brawl.length <= 1) break;
      brawlRoom.toggleMiniGame(kind, false);
    }
    expect(brawlRoom.liveMiniGamePools().brawl).toHaveLength(1);
    const lastBrawl = brawlRoom.liveMiniGamePools().brawl[0]!;
    expect(() => brawlRoom.toggleMiniGame(lastBrawl, false)).toThrow(/Duel game and one Brawl game/);
    expect(brawlRoom.liveMiniGamePools().brawl).toEqual([lastBrawl]);
  });

  it('syncs Trivia with the existing lobby setting and restores choices after rematch', () => {
    const room = lobbyRoom();
    expect(room.includeTrivia).toBe(true);
    room.toggleMiniGame('trivia', true);
    expect(room.includeTrivia).toBe(true);
    expect(room.liveMiniGamePools().duel).toContain('trivia');
    room.toggleMiniGame('memory', false);
    room.setIncludeTrivia(false);
    expect(room.includeTrivia).toBe(false);
    expect(room.liveMiniGamePools().duel).not.toContain('trivia');
    room.startGame(1_000);
    expect(() => room.toggleMiniGame('memory', true)).toThrow(/lobby/);
    const snap = room.toSnapshot();
    const restored = GameRoom.fromSnapshot(snap, 1);
    expect(restored.disabledMiniGames).toContain('memory');
    room.phase = 'GAME_OVER';
    room.playAgain();
    expect(room.disabledMiniGames).toContain('memory');
    expect(room.includeTrivia).toBe(false);
    room.enableAllMiniGames();
    expect(room.disabledMiniGames).toEqual([]);
    expect(room.includeTrivia).toBe(true);
  });

  it('blocks the lobby Trivia switch from turning off the last remaining Duel or Brawl game', () => {
    const room = lobbyRoom();
    room.setIncludeTrivia(true);
    for (const kind of BRAWL_MINI_GAME_KINDS) room.toggleMiniGame(kind, false);
    expect(room.liveMiniGamePools().brawl).toEqual(['trivia']);
    expect(() => room.setIncludeTrivia(false)).toThrow(/Duel game and one Brawl game/);
    expect(room.includeTrivia).toBe(true);
    expect(room.liveMiniGamePools().brawl).toEqual(['trivia']);
    expect(room.liveMiniGamePools().duel.length).toBeGreaterThanOrEqual(1);
  });
});

describe('host mini-game sockets', () => {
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

  it('broadcasts host toggles and rejects players', async () => {
    const server = createHexpulsionServer({ persist: false, timerScale: 1 });
    closeServer = server.close;
    await new Promise<void>((resolve) => server.httpServer.listen(0, '127.0.0.1', resolve));
    const port = (server.httpServer.address() as AddressInfo).port;

    const host = await connect(port);
    sockets.push(host);
    const created = await emitAck<{ ok: boolean; roomCode?: string; hostToken?: string }>(host, 'host:create', {});
    expect(created.ok).toBe(true);
    expect(server.rooms.get(created.roomCode!)?.toPublicState().disabledMiniGames).toEqual([]);

    const turnedOff = waitForSync(host, (payload) => payload.public.disabledMiniGames.includes('rps'), 'rps off');
    host.emit('host:toggleMiniGame', { roomCode: created.roomCode, hostToken: created.hostToken, kind: 'rps', enabled: false });
    expect((await turnedOff).public.disabledMiniGames).toContain('rps');

    const player = await connect(port);
    sockets.push(player);
    await emitAck(player, 'player:join', {
      roomCode: created.roomCode,
      name: 'Alex',
      avatar: emoji('🦊'),
      ageBracket: '19-35',
    });

    const playerRejected = new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('player mini-game toggle was not rejected')), 4000);
      player.on('room:error', (payload: { message: string }) => {
        clearTimeout(timer);
        resolve(payload.message);
      });
    });
    player.emit('host:toggleMiniGame', { roomCode: created.roomCode, hostToken: created.hostToken, kind: 'rps', enabled: true });
    expect(await playerRejected).toMatch(/Host only/);
    expect(server.rooms.get(created.roomCode!)?.disabledMiniGames).toContain('rps');
  });
});
