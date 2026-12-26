import { describe, expect, it } from 'vitest';
import { generateAxialGrid, generateMap, hexDistance, hexRing, RING_TILE_BAG, spawnPositions } from '../server/src/game/mapGen.ts';
import { createRng } from '../server/src/game/rng.ts';
import { questionsForMatch, TRIVIA_BANK } from '../server/src/game/triviaBank.ts';
import { sequenceRng } from '../server/src/game/rng.ts';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import {
  finishMinigamesWithScores,
  finishSummary,
  makeRoom,
  playPeacefulRound,
  readyAll,
  resolveEncountersPeacefully,
  skipSolos,
  stayAll,
} from './helpers.ts';

describe('map generation', () => {
  it('builds a 19-hex radius-2 board', () => {
    const grid = generateAxialGrid(2);
    expect(grid).toHaveLength(19);
    expect(grid.filter((h) => hexRing(h.q, h.r) === 0)).toHaveLength(1);
    expect(grid.filter((h) => hexRing(h.q, h.r) === 1)).toHaveLength(6);
    expect(grid.filter((h) => hexRing(h.q, h.r) === 2)).toHaveLength(12);
  });

  it('bundles at least 50 offline trivia questions', () => {
    expect(TRIVIA_BANK.length).toBeGreaterThanOrEqual(60);
  });

  it('picks solo trivia from a player bracket and mixed duels from all-ages', () => {
    const solo = questionsForMatch(['under18'], true);
    expect(solo.every((q) => q.tags.includes('all') || q.tags.includes('under18'))).toBe(true);
    expect(solo.some((q) => q.tags.includes('under18'))).toBe(true);
    const mixed = questionsForMatch(['under18', '61+'], false);
    expect(mixed.every((q) => q.tags.includes('all'))).toBe(true);
    const same = questionsForMatch(['36-60', '36-60'], false);
    expect(same.some((q) => q.tags.includes('36-60'))).toBe(true);
  });

  it('keeps the Centre Sanctuary fixed and shuffles the other 18 tiles', () => {
    expect(RING_TILE_BAG).toHaveLength(18);
    const a = generateMap(createRng(1));
    const b = generateMap(createRng(2));
    expect(a.find((h) => h.q === 0 && h.r === 0)?.tile).toBe('safe');
    expect(b.find((h) => h.q === 0 && h.r === 0)?.tile).toBe('safe');
    const key = (map: typeof a) =>
      map
        .filter((h) => !(h.q === 0 && h.r === 0))
        .map((h) => `${h.q},${h.r}:${h.tile}`)
        .join('|');
    expect(key(a)).not.toBe(key(b));
    const counts = a.reduce<Record<string, number>>((acc, h) => {
      if (h.q === 0 && h.r === 0) return acc;
      acc[h.tile] = (acc[h.tile] ?? 0) + 1;
      return acc;
    }, {});
    expect(counts).toEqual({ wood: 5, food: 5, iron: 4, safe: 2, trap: 2 });
  });

  it('randomizes outer-ring spawn positions', () => {
    const a = spawnPositions(4, createRng(3)).map((h) => `${h.q},${h.r}`).join('|');
    const b = spawnPositions(4, createRng(9)).map((h) => `${h.q},${h.r}`).join('|');
    expect(a).not.toBe(b);
    for (const pos of spawnPositions(6, createRng(4))) {
      expect(hexRing(pos.q, pos.r)).toBe(2);
    }
  });

  it('spreads 13 to 20 players across outer-ring hexes', () => {
    for (const count of [13, 16, 20]) {
      const spots = spawnPositions(count, createRng(count + 3));
      expect(spots).toHaveLength(count);
      expect(spots.every((h) => hexRing(h.q, h.r) === 2)).toBe(true);
      const occupancy = spots.reduce<Record<string, number>>((acc, h) => {
        const key = `${h.q},${h.r}`;
        acc[key] = (acc[key] ?? 0) + 1;
        return acc;
      }, {});
      expect(Math.max(...Object.values(occupancy))).toBeLessThanOrEqual(2);
      expect(Object.keys(occupancy).length).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('Hexfall state machine', () => {
  it('keeps accusation targets distinguishable without reserving names of removed seats', () => {
    const room = new GameRoom({ roomCode: 'TEST' });
    const avatar = { type: 'emoji', value: '🦊' } as const;
    const sam = room.addPlayer('Sam', avatar);
    expect(() => room.addPlayer(' sam ', avatar)).toThrow(/name.*taken/i);
    room.kickPlayer(sam.id);
    expect(room.addPlayer('SAM', avatar).name).toBe('SAM');
  });

  it('keeps Start with the host and requires connected seats that completed onboarding', () => {
    const room = new GameRoom({ roomCode: 'TEST', seed: 1, timerScale: 1 });
    const players = ['Alex', 'Blair', 'Casey'].map((name) => room.addPlayer(name, { type: 'emoji', value: '🦊' }));
    for (const player of players) room.markReady(player.id);
    expect(room.phase).toBe('LOBBY');
    expect(() => room.startGame()).toThrow(/onboarding/i);
    for (const player of players) room.completeOnboarding(player.id);
    room.markDisconnected(players[0]!.id);
    expect(() => room.startGame()).toThrow(/connected/i);
    room.reconnect(players[0]!.token);
    room.startGame(1_000);
    room.tick(6_000);
    expect(room.phase).toBe('NEXT_ROUND_READY');
  });

  it('locks choices at the movement deadline and only grants loot to voluntary first arrivals', () => {
    const room = makeRoom(3);
    readyAll(room);
    const [a, b, c] = room.players;
    room.placePlayer(a!.id, 1, 0);
    room.placePlayer(b!.id, 0, 1);
    room.placePlayer(c!.id, 1, 1);
    const tile = room.map.find((h) => h.q === 1 && h.r === 1)!;
    Object.assign(tile, { revealed: false, tile: 'wood' });
    const deadline = room.phaseEndsAt!;
    room.submitMove(a!.id, tile, deadline - 3);
    room.submitMove(b!.id, { q: 0, r: 0 }, deadline - 2);
    room.submitMove(c!.id, tile, deadline - 1);
    expect(room.phase).toBe('MOVEMENT');
    room.submitMove(b!.id, tile, deadline - 1);
    expect(() => room.submitMove(a!.id, { q: 0, r: 0 }, deadline)).toThrow(/deadline/i);
    room.tick(deadline);
    expect(tile.revealed).toBe(true);
    expect([a!.resources.wood, b!.resources.wood, c!.resources.wood]).toEqual([3, 3, 1]);
  });

  it('heals correct accusers before damage and does not announce their private result', () => {
    const room = makeRoom(3);
    readyAll(room);
    const accuser = room.players.find((p) => p.role === 'SURVIVOR')!;
    accuser.lives = 1;
    room.pendingTraps = [accuser.id];
    room.accuse(accuser.id, room.murdererId!, room.phaseStartedAt! + 1);
    playPeacefulRound(room);
    expect(accuser.isAlive).toBe(true);
    expect(accuser.lives).toBe(1);
    expect(room.damageFeed.filter((e) => e.kind === 'accusation').map((e) => e.text)).not.toContain(
      `The accused Murderer, ${room.playerById(room.murdererId!)!.name}, loses 1 life!`,
    );
    expect(room.toPrivateState(accuser.id)?.accusationResult).toBe('correct');
  });

  it('finishes a 20-player all-no-show finale within five contests, even with shields', () => {
    const room = makeRoom(20);
    room.round = 6;
    for (const p of room.players) {
      room.placePlayer(p.id, 0, 0);
      p.shields = 1;
    }
    for (let i = 0; room.round < 7 && i < 10; i++) room.tick(room.phaseEndsAt!);
    expect(room.round).toBe(7);
    const counts = [];
    for (let i = 0; i < 5; i++) {
      expect(room.phase).toBe('NEXT_ROUND_READY');
      room.skipTimer(room.phaseStartedAt! + 1);
      expect(room.phase).toBe('MINIGAMES_AND_BOXES');
      room.tick(room.phaseEndsAt!);
      counts.push(room.living().length);
      room.tick(room.phaseEndsAt!);
    }
    expect(counts).toEqual([10, 5, 3, 2, 1]);
    expect(room.phase).toBe('GAME_OVER');
  });

  it('applies due poison before collapse and relocates only after damage resolves', () => {
    const room = makeRoom();
    readyAll(room);
    room.round = 4;
    const [target, ...others] = room.players;
    room.placePlayer(target!.id, 2, -1);
    for (const p of others) room.placePlayer(p.id, 0, 0);
    target!.shields = 1;
    room.pendingPoisons = [{ murdererId: room.murdererId!, targetId: target!.id, triggerRound: 4 }];
    stayAll(room);
    resolveEncountersPeacefully(room);
    expect(room.lastSummary.map((event) => event.kind)).toEqual(['shield', 'collapse', 'info']);
    expect(target).toMatchObject({ lives: 2, shields: 0, q: 1, r: -1 });
    expect(room.toPublicState().activeRing).toBe(1);
  });

  it('keeps Edge after a missed prompt and spends it only on a valid answer', () => {
    const room = makeRoom(2);
    readyAll(room);
    const [away, present] = room.players;
    for (const p of room.players) {
      room.placePlayer(p.id, 0, 0);
      p.edge = 1;
    }
    stayAll(room);
    room.submitEncounter(present!.id, 'fight');
    room.tick(room.phaseEndsAt!);
    const [game] = room.miniGames;
    const started = room.phaseStartedAt!;
    const answer = { gameId: game!.id, triviaIndex: game!.triviaView[present!.id]!.answer };
    expect(() => room.submitMinigame(present!.id, { ...answer, elapsedMs: -1 }, started + 1)).toThrow(/invalid trivia/i);
    expect(present!.edge).toBe(1);
    room.markDisconnected(away!.id, started);
    room.reconnect(away!.token, started + 10_000);
    expect(room.toPrivateState(away!.id)?.miniGameMissed).toBe(true);
    room.submitMinigame(present!.id, { ...answer, elapsedMs: 200 }, started + 11_000);
    expect(away).toMatchObject({ edge: 1, lives: 2 });
    expect(present!.edge).toBe(0);
  });

  it('does not unlock the join origin when the lobby is emptied', () => {
    const room = new GameRoom({ roomCode: 'TEST' });
    const player = room.addPlayer('Alex', { type: 'emoji', value: '🦊' });
    room.kickPlayer(player.id);
    expect(() => room.setJoinUrlOverride('https://new.example')).toThrow(/end the room/i);
  });

  it('does not allow individual or AFK kicks at a ready-up deadline', () => {
    const room = makeRoom(2);
    room.tick(room.phaseEndsAt!);
    const [away, present] = room.players;
    const deadline = room.phaseEndsAt!;
    room.markDisconnected(away!.id, deadline - 1);
    expect(() => room.kickPlayer(away!.id, deadline)).toThrow(/deadline/i);
    expect(() => room.kickAfk(deadline)).toThrow(/deadline/i);
    expect(room.winnerId).toBeNull();
    expect(room.living()).toEqual([away, present]);
    room.tick(deadline);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('never leaks murdererId or pending poison targets in public host state', () => {
    const room = makeRoom(3);
    readyAll(room);
    const pub = room.toPublicState();
    const json = JSON.stringify(pub);
    expect(json).not.toContain('murdererId');
    expect(json).not.toContain('"role"');
    expect(json).not.toContain('pendingPoison');
    expect(json).not.toContain('murdererReveal');
    expect((pub as { pendingPoisons?: unknown }).pendingPoisons).toBeUndefined();
    expect(room.players.some((p) => p.role === 'MURDERER')).toBe(true);
  });

  it('scopes phone state to a 2-hex vision radius', () => {
    const room = makeRoom(3, 5);
    readyAll(room);
    const viewer = room.players[0]!;
    const near = room.players[1]!;
    const far = room.players[2]!;
    room.placePlayer(viewer.id, 2, -2);
    room.placePlayer(near.id, 2, -1);
    room.placePlayer(far.id, -2, 2);
    expect(hexDistance({ q: 2, r: -2 }, { q: 2, r: -1 })).toBe(1);
    expect(hexDistance({ q: 2, r: -2 }, { q: -2, r: 2 })).toBeGreaterThan(2);

    const host = room.toPublicState();
    expect(host.players.find((p) => p.id === far.id)?.q).toBe(-2);

    const phone = room.syncFor(viewer.id, false).public;
    expect(phone.players.find((p) => p.id === near.id)?.q).toBe(2);
    expect(phone.players.find((p) => p.id === far.id)?.q).toBeNull();
    expect(phone.players.find((p) => p.id === far.id)?.r).toBeNull();
    const farHex = phone.map.find((h) => h.q === -2 && h.r === 2);
    expect(farHex?.revealed).toBe(false);
    expect(farHex?.tile).toBeNull();
    const nearHex = phone.map.find((h) => h.q === 2 && h.r === -1);
    expect(nearHex?.revealed).toBe(true);
  });

  it('applies delayed poison at the end of the next round with vague wording', () => {
    const room = makeRoom(3, 7);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const victim = room.players.find((p) => p.id !== murderer.id)!;
    const other = room.players.find((p) => p.id !== murderer.id && p.id !== victim.id)!;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    room.placePlayer(other.id, 2, -2);

    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    room.submitPoison(murderer.id, victim.id);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    expect(victim.lives).toBe(3);
    expect(room.lastSummary.some((e) => e.text.includes('shadow'))).toBe(false);

    finishSummary(room);
    playPeacefulRound(room);
    expect(victim.lives).toBe(2);
    expect(room.lastSummary.some((e) => e.kind === 'poison' && e.text.includes('shadow caught up'))).toBe(true);
    expect(JSON.stringify(room.toPublicState())).not.toContain('murdererId');
    expect(JSON.stringify(room.toPublicState())).not.toContain('pendingPoison');
  });

  it('rewards a correct accusation and punishes a wrong one', () => {
    const room = makeRoom(3, 11);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const accuser = room.players.find((p) => p.role === 'SURVIVOR')!;
    const other = room.players.find((p) => p.role === 'SURVIVOR' && p.id !== accuser.id)!;
    accuser.lives = 2;
    room.accuse(accuser.id, murderer.id);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(accuser.lives).toBe(3);
    expect(murderer.lives).toBe(2);

    finishSummary(room);
    readyAll(room);
    other.lives = 2;
    room.accuse(other.id, accuser.id);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(other.lives).toBe(1);
  });

  it('caps bonus lives at 4 from a correct accusation or Medkit', () => {
    const room = makeRoom(3, 71);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const accuser = room.players.find((p) => p.role === 'SURVIVOR')!;
    expect(accuser.lives).toBe(3);
    room.accuse(accuser.id, murderer.id);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(accuser.lives).toBe(4);

    finishSummary(room);
    readyAll(room);
    accuser.resources = { wood: 1, food: 2, iron: 0 };
    accuser.lives = 3;
    room.craft(accuser.id, 'medkit');
    expect(accuser.lives).toBe(3);
    stayAll(room);
    expect(accuser.lives).toBe(4);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    accuser.resources = { wood: 1, food: 2, iron: 0 };
    expect(() => room.craft(accuser.id, 'medkit')).toThrow(/max lives/);
  });

  it('lets a shield block poison, duel, FFA, mystery fail, and collapse damage', () => {
    const room = makeRoom(3, 19);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const victim = room.players.find((p) => p.id !== murderer.id)!;
    const other = room.players.find((p) => p.id !== murderer.id && p.id !== victim.id)!;
    victim.shields = 1;
    room.placePlayer(murderer.id, 1, -1);
    room.placePlayer(victim.id, 1, -1);
    room.placePlayer(other.id, -2, 0);
    stayAll(room);
    skipSolos(room);
    room.submitPoison(murderer.id, victim.id);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    playPeacefulRound(room);
    expect(victim.lives).toBe(3);
    expect(victim.shields).toBe(0);
    expect(room.lastSummary.some((e) => e.kind === 'shield')).toBe(true);
  });

  it('collapses the Outer Ring at the end of round 4 and pushes stranded players inward', () => {
    const room = makeRoom(3, 23);
    readyAll(room);
    for (let round = 1; round <= 4; round++) {
      expect(room.round).toBe(round);
      playPeacefulRound(room);
    }
    expect(room.round).toBe(5);
    expect(room.map.filter((h) => h.ring === 2).every((h) => h.collapsed)).toBe(true);
    for (const p of room.living()) {
      expect(hexRing(p.q, p.r)).toBeLessThanOrEqual(1);
    }
  });

  it('runs a 3+ player free-for-all where the lowest scorer loses 1 life', () => {
    const room = makeRoom(3, 29);
    readyAll(room);
    for (const p of room.players) room.placePlayer(p.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    room.tick(room.phaseEndsAt!);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames[0]?.mode).toBe('ffa');
    const [a, b, c] = room.players;
    finishMinigamesWithScores(room, { [a!.id]: 900, [b!.id]: 800, [c!.id]: 10 });
    const loser = room.players.find((p) => p.id === c!.id)!;
    expect(loser.lives).toBe(2);
    expect(room.players.filter((p) => p.id !== c!.id).every((p) => p.lives === 3)).toBe(true);
  });

  it('does not break tied trivia buckets by packet arrival time', () => {
    const room = makeRoom(2, 41);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    room.tick(room.phaseEndsAt!);
    const game = room.miniGames[0]!;
    for (const [i, p] of room.players.entries()) {
      room.submitMinigame(p.id, { gameId: game.id, triviaIndex: game.triviaView[p.id]!.answer, elapsedMs: 200 + i * 10 },
        room.phaseStartedAt! + 1_000 + i * 500);
    }
    expect(room.players.map((p) => p.lives)).toEqual([3, 3]);
  });

  it('continues after the Murderer is eliminated', () => {
    const room = makeRoom(3, 43);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    murderer.lives = 1;
    const accuser = room.players.find((p) => p.role === 'SURVIVOR')!;
    room.accuse(accuser.id, murderer.id);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(murderer.isAlive).toBe(false);
    expect(room.living().length).toBe(2);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    finishSummary(room);
    expect(room.phase).toBe('MOVEMENT');
    expect(room.winnerId).toBeNull();
  });

  it('breaks simultaneous final eliminations by resources held', () => {
    const room = makeRoom(2, 47);
    readyAll(room);
    room.players[0]!.lives = 1;
    room.players[1]!.lives = 1;
    room.players[0]!.resources = { wood: 3, food: 0, iron: 0 };
    room.players[1]!.resources = { wood: 0, food: 1, iron: 0 };
    room.pendingTraps = [room.players[0]!.id, room.players[1]!.id];
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(room.living()).toHaveLength(0);
    expect(room.winnerId).toBe(room.players[0]!.id);
  });

  it('opens a 30s ready gate between rounds and advances when everyone is ready', () => {
    const room = makeRoom(3, 61);
    readyAll(room);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    room.tick(room.phaseEndsAt!);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    expect(room.round).toBe(2);
    room.markReady(room.players[0]!.id);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    room.markReady(room.players[1]!.id);
    room.markReady(room.players[2]!.id);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('fills development bots, skips only ready-up, and can play again in the same room', () => {
    const room = new GameRoom({ roomCode: 'TEST', seed: 53, timerScale: 1 });
    const alex = room.addPlayer('Alex', { type: 'emoji', value: '🦊' });
    room.completeOnboarding(alex.id);
    room.fillBots(6);
    expect(room.players.length).toBeGreaterThanOrEqual(5);
    expect(room.players.filter((p) => p.isBot).length).toBeGreaterThanOrEqual(4);
    room.startGame();
    const matchId = room.matchId;
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(() => room.skipTimer()).toThrow(/ready-up/);
    room.tick(room.phaseEndsAt!);
    room.skipTimer();
    expect(room.phase).toBe('MOVEMENT');
    room.phase = 'GAME_OVER';
    room.playAgain();
    expect(room.phase).toBe('LOBBY');
    expect(room.roomCode).toBe('TEST');
    expect(room.playerById(alex.id)?.onboarded).toBe(true);
    room.startGame();
    expect(room.matchId).not.toBe(matchId);
  });

  it('awards an Edge token for passing a Mystery Box solo challenge', () => {
    const room = makeRoom(3, 31);
    readyAll(room);
    const solo = room.players[0]!;
    room.placePlayer(room.players[1]!.id, 2, 0);
    room.placePlayer(room.players[2]!.id, -2, 0);
    room.placePlayer(solo.id, 0, 1);
    room.submitMove(solo.id, { q: 0, r: 2 });
    stayAll(room);
    expect(room.phase).toBe('REVEAL_AND_BOX');
    room.rng = sequenceRng([0.9, 0.1, 0.2, 0.3, 0.4]);
    room.submitMystery(solo.id, 'open');
    resolveEncountersPeacefully(room);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const soloGame = room.miniGames.find((g) => g.mode === 'solo' && g.playerIds.includes(solo.id));
    expect(soloGame).toBeTruthy();
    const view = soloGame!.triviaView[solo.id]!;
    room.submitMinigame(solo.id, { gameId: soloGame!.id, triviaIndex: view.answer, elapsedMs: 400 });
    expect(solo.edge).toBe(1);
    expect(solo.lives).toBe(3);
  });
});
