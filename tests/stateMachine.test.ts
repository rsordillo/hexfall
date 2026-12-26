import { describe, expect, it } from 'vitest';
import { generateAxialGrid, generateMap, hexDistance, hexRing, RING_TILE_BAG, spawnPositions } from '../server/src/game/mapGen.ts';
import { createRng } from '../server/src/game/rng.ts';
import { questionsForMatch, TRIVIA_BANK } from '../server/src/game/triviaBank.ts';
import { sequenceRng } from '../server/src/game/rng.ts';
import { AVATAR_MAX_BYTES, GameRoom, isValidAvatar } from '../server/src/game/stateMachine.ts';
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
    expect(TRIVIA_BANK.length).toBeGreaterThanOrEqual(80);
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
    const danger = a.filter((h) => h.danger);
    expect(danger).toHaveLength(4);
    expect(danger.every((h) => h.tile === 'wood' || h.tile === 'food' || h.tile === 'iron')).toBe(true);
    expect(a.every((h) => h.tile !== 'trap')).toBe(true);
    const counts = a.reduce<Record<string, number>>((acc, h) => {
      if (h.q === 0 && h.r === 0) return acc;
      acc[h.tile] = (acc[h.tile] ?? 0) + 1;
      return acc;
    }, {});
    expect((counts.wood ?? 0) + (counts.food ?? 0) + (counts.iron ?? 0) + (counts.safe ?? 0)).toBe(18);
  });

  it('randomizes spawn positions for small and full boards', () => {
    const a = spawnPositions(4, createRng(3)).map((h) => `${h.q},${h.r}`).join('|');
    const b = spawnPositions(4, createRng(9)).map((h) => `${h.q},${h.r}`).join('|');
    expect(a).not.toBe(b);
    for (const pos of spawnPositions(4, createRng(4))) {
      expect(hexRing(pos.q, pos.r)).toBeGreaterThan(0);
    }
    for (const pos of spawnPositions(6, createRng(4))) {
      expect(hexRing(pos.q, pos.r)).toBeGreaterThan(0);
    }
  });

  it('spreads 13 to 20 players across non-sanctuary hexes', () => {
    for (const count of [13, 16, 20]) {
      const spots = spawnPositions(count, createRng(count + 3));
      expect(spots).toHaveLength(count);
      expect(spots.every((h) => !(h.q === 0 && h.r === 0))).toBe(true);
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
  it('never leaks murdererId or pending poison targets in public host state', () => {
    const room = makeRoom(3);
    readyAll(room);
    const pub = room.toPublicState();
    const json = JSON.stringify(pub);
    expect(json).not.toContain('murdererId');
    expect(json).not.toContain('"role"');
    expect(json).not.toContain('pendingPoison');
    expect(pub.murdererReveal).toBeNull();
    expect((pub as { pendingPoisons?: unknown }).pendingPoisons).toBeUndefined();
    expect(room.players.some((p) => p.role === 'MURDERER')).toBe(true);
    expect(pub.players.every((p) => !('resources' in p))).toBe(true);
    expect(room.syncFor(room.players[0]!.id, false).public.players.every((p) => !('resources' in p))).toBe(true);
    expect(room.syncFor(room.players[0]!.id, false).private?.resources).toEqual(room.players[0]!.resources);
  });

  it('sends the full board to phones while still enforcing 1-step moves', () => {
    const room = makeRoom(15, 5);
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
    const phone = room.syncFor(viewer.id, false).public;
    expect(phone.map).toEqual(host.map);
    expect(phone.players.map((p) => ({ id: p.id, q: p.q, r: p.r }))).toEqual(
      host.players.map((p) => ({ id: p.id, q: p.q, r: p.r })),
    );
    expect(phone.map).toHaveLength(19);
    expect(phone.map.every((h) => h.tile !== null && h.revealed)).toBe(true);
    expect(phone.players.find((p) => p.id === far.id)?.q).toBe(-2);
    expect(phone.players.find((p) => p.id === far.id)?.r).toBe(2);
    const farHex = phone.map.find((h) => h.q === -2 && h.r === 2);
    expect(farHex?.tile).toBeTruthy();
    expect(farHex?.revealed).toBe(true);

    const legal = room.syncFor(viewer.id, false).private?.prompt.legalMoves ?? [];
    expect(legal.every((h) => hexDistance({ q: viewer.q, r: viewer.r }, h) <= 1)).toBe(true);
    expect(legal.some((h) => h.q === -2 && h.r === 2)).toBe(false);
    expect(() => room.submitMove(viewer.id, { q: -2, r: 2 })).toThrow(/Illegal move/);
    room.submitMove(viewer.id, { q: 2, r: -1 });
    expect(viewer.pendingMove).toEqual({ q: 2, r: -1 });
  });

  it('shows every tile on phone maps from round 1, matching the host board', () => {
    const room = new GameRoom({ roomCode: 'MAP', seed: 21, timerScale: 1 });
    room.addPlayer('Alex', { type: 'emoji', value: '🦊' }, '19-35');
    room.addPlayer('Blair', { type: 'emoji', value: '🐻' }, '19-35');
    room.addPlayer('Casey', { type: 'emoji', value: '🐼' }, '19-35');
    room.addPlayer('Drew', { type: 'emoji', value: '🦁' }, '19-35');
    room.addPlayer('Eden', { type: 'emoji', value: '🐸' }, '19-35');
    room.addPlayer('Fran', { type: 'emoji', value: '🐵' }, '19-35');
    for (const p of room.players) room.completeOnboarding(p.id);
    room.startGame(1_000);
    readyAll(room);
    const viewer = room.players[0]!;
    room.placePlayer(viewer.id, 2, -2);
    room.placePlayer(room.players[1]!.id, 2, -1);
    room.placePlayer(room.players[2]!.id, -2, 2);
    expect(room.map.every((h) => h.revealed === false)).toBe(true);

    const host = room.toPublicState();
    expect(host.map.every((h) => h.tile !== null)).toBe(true);
    expect(host.map.find((h) => h.q === 0 && h.r === 0)?.tile).toBe('safe');

    const phone = room.syncFor(viewer.id, false).public;
    expect(phone.map).toEqual(host.map);
    const farHex = phone.map.find((h) => h.q === -2 && h.r === 2);
    expect(farHex?.tile).toBeTruthy();
    expect(farHex?.revealed).toBe(true);
    expect(phone.map.some((h) => h.danger)).toBe(host.map.some((h) => h.danger));
    expect(phone.players.find((p) => p.id === room.players[2]!.id)?.q).toBe(-2);
  });

  it('still allows a 2-step lock only when Double Move is armed', () => {
    const room = makeRoom(15, 5);
    readyAll(room);
    const player = room.players[0]!;
    room.placePlayer(player.id, 2, -2);
    player.resources = { wood: 1, food: 1, iron: 1 };
    const twoStep = { q: 0, r: -2 };
    expect(hexDistance({ q: 2, r: -2 }, twoStep)).toBe(2);
    expect(() => room.submitMove(player.id, twoStep)).toThrow(/Illegal move/);

    room.usePower(player.id, 'doubleMove');
    const legal = room.syncFor(player.id, false).private?.prompt.legalMoves ?? [];
    expect(legal.some((h) => h.q === twoStep.q && h.r === twoStep.r)).toBe(true);
    expect(legal.every((h) => hexDistance({ q: player.q, r: player.r }, h) <= 2)).toBe(true);
    room.submitMove(player.id, twoStep);
    expect(player.pendingMove).toEqual(twoStep);
  });

  it('applies delayed poison at the end of the next round with vague wording', () => {
    const room = makeRoom(3, 7);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const victim = room.players.find((p) => p.id !== murderer.id)!;
    const other = room.players.find((p) => p.id !== murderer.id && p.id !== victim.id)!;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    room.placePlayer(other.id, 1, 0);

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
    expect(room.lastSummary.some((e) => e.kind === 'murder' && e.severity === 'danger' && e.text.includes(victim.name) && e.text.includes('was murdered on'))).toBe(true);
    expect(JSON.stringify(room.toPublicState())).not.toContain('murdererId');
    expect(JSON.stringify(room.toPublicState())).not.toContain('pendingPoison');
  });

  it('rewards a correct accusation and punishes a wrong one', () => {
    const room = makeRoom(3, 11);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const accuser = room.players.find((p) => p.role === 'SURVIVOR')!;
    const other = room.players.find((p) => p.role === 'SURVIVOR' && p.id !== accuser.id)!;
    for (const p of room.players) room.placePlayer(p.id, 0, 0);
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
    expect(accuser.lives).toBe(4);
    accuser.resources = { wood: 1, food: 2, iron: 0 };
    expect(() => room.craft(accuser.id, 'medkit')).toThrow(/max lives/);
  });

  it('lets a shield block poison, duel, FFA, mystery fail, and collapse damage', () => {
    const room = makeRoom(3, 19);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const victim = room.players.find((p) => p.id !== murderer.id)!;
    const other = room.players.find((p) => p.id !== murderer.id && p.id !== victim.id)!;
    victim.inventory.shield = 1;
    victim.shields = 1;
    victim.shieldArmed = true;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    room.placePlayer(other.id, 0, 0);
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

  it('warns cracking tiles for a round, then drops them and pushes stranded players inward', () => {
    const room = makeRoom(3, 23);
    readyAll(room);
    expect(room.map.filter((h) => h.ring === 2).every((h) => h.collapsed)).toBe(true);
    playPeacefulRound(room);
    expect(room.round).toBe(2);
    expect(room.phase).toBe('MOVEMENT');
    const cracking = room.map.filter((h) => h.cracking);
    expect(cracking).toHaveLength(1);
    expect(cracking[0]!.q === 0 && cracking[0]!.r === 0).toBe(false);
    const tile = cracking[0]!;
    const victim = room.players[0]!;
    room.placePlayer(victim.id, tile.q, tile.r);
    const livesBefore = victim.lives;
    playPeacefulRound(room);
    expect(room.map.find((h) => h.q === tile.q && h.r === tile.r)?.collapsed).toBe(true);
    expect(victim.lives).toBe(livesBefore - 1);
    expect(hexRing(victim.q, victim.r)).toBeLessThan(hexRing(tile.q, tile.r) || 1);
    expect(room.map.find((h) => h.q === victim.q && h.r === victim.r)?.collapsed).toBe(false);
  });

  it('runs a 3+ player free-for-all where the lowest scorer loses 1 life', () => {
    const room = makeRoom(3, 29);
    readyAll(room);
    for (const p of room.players) room.placePlayer(p.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    room.expirePhase(8_000);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames[0]?.mode).toBe('brawl');
    const [a, b, c] = room.players;
    finishMinigamesWithScores(room, { [a!.id]: 900, [b!.id]: 800, [c!.id]: 10 });
    const loser = room.players.find((p) => p.id === c!.id)!;
    expect(loser.lives).toBe(2);
    expect(room.players.filter((p) => p.id !== c!.id).every((p) => p.lives === 3)).toBe(true);
  });

  it('draws equal mini-game scores regardless of network arrival order', () => {
    const room = makeRoom(2, 41);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    const murderer = room.players.find((p) => p.role === 'MURDERER');
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(9_000);
    const game = room.miniGames[0]!;
    game.results[room.players[0]!.id] = 500;
    game.results[room.players[1]!.id] = 500;
    game.submitted[room.players[0]!.id] = true;
    game.submitted[room.players[1]!.id] = true;
    game.submittedAt[room.players[0]!.id] = 1000;
    game.submittedAt[room.players[1]!.id] = 1400;
    room.players[0]!.miniGameSubmitted = true;
    room.players[1]!.miniGameSubmitted = true;
    room.expirePhase(12_000);
    expect(room.players[0]!.lives).toBe(3);
    expect(room.players[1]!.lives).toBe(3);
    expect(room.toPublicState().roundWashup?.contests[0]?.players.map(({ rank, outcome }) => [rank, outcome]))
      .toEqual([[1, 'tie'], [1, 'tie']]);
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
    if (room.phaseEndsAt == null) room.continueRound(room.round);
    else room.expirePhase(20_000);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    expect(room.round).toBe(2);
    room.markReady(room.players[0]!.id);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    room.markReady(room.players[1]!.id);
    room.markReady(room.players[2]!.id);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('lets a player change a pending move and exposes it privately', () => {
    const room = makeRoom(3, 17);
    readyAll(room);
    const player = room.players[0]!;
    const legal = room.syncFor(player.id, false).private?.prompt.legalMoves ?? [];
    const stay = { q: player.q, r: player.r };
    const step = legal.find((h) => h.q !== stay.q || h.r !== stay.r);
    expect(step).toBeTruthy();
    room.submitMove(player.id, stay);
    expect(room.syncFor(player.id, false).private?.pendingMove).toEqual(stay);
    room.submitMove(player.id, step!);
    expect(room.players[0]!.pendingMove).toEqual(step);
    expect(room.syncFor(player.id, false).private?.submittedMove).toBe(true);
    expect(room.syncFor(player.id, false).private?.pendingMove).toEqual(step);
  });

  it('accepts a compact photo avatar and keeps it on the public roster', () => {
    const room = new GameRoom({ roomCode: 'PIC', seed: 8, timerScale: 1 });
    const dataUrl =
      'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAADAAAAAAAAAAECAwQFBgcICQoLDA0ODxAR/8QAHwEABgMBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoLDA0ODxAR/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAHwAAAQUBAQEBAQEAAAADAAAAAAAAAAECAwQFBgcICQoLDA0ODxAR/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAwDAQACEQMRAD8AVN//2Q==';
    const player = room.addPlayer('Alex', { type: 'photo', dataUrl }, '19-35');
    expect(player.avatar.type).toBe('photo');
    expect(room.toPublicState().players[0]?.avatar).toEqual({ type: 'photo', dataUrl });
  });

  it('accepts a high-resolution photo avatar and rejects payloads over the cap', () => {
    expect(AVATAR_MAX_BYTES).toBeGreaterThanOrEqual(120 * 1024);
    const room = new GameRoom({ roomCode: 'HID', seed: 11, timerScale: 1 });
    const highRes = `data:image/jpeg;base64,${'A'.repeat(Math.ceil((110 * 1024 * 4) / 3))}`;
    expect(isValidAvatar({ type: 'photo', dataUrl: highRes })).toBe(true);
    const player = room.addPlayer('Alex', { type: 'photo', dataUrl: highRes }, '19-35');
    expect(player.avatar).toEqual({ type: 'photo', dataUrl: highRes });
    const tooBig = `data:image/jpeg;base64,${'A'.repeat(Math.ceil(((AVATAR_MAX_BYTES + 2048) * 4) / 3))}`;
    expect(isValidAvatar({ type: 'photo', dataUrl: tooBig })).toBe(false);
    expect(() => room.addPlayer('Blair', { type: 'photo', dataUrl: tooBig }, '19-35')).toThrow(/Invalid avatar/);
  });

  it('fills bots, skips timers, and can play again in the same room', () => {
    const room = new GameRoom({ roomCode: 'TEST', seed: 53, timerScale: 1 });
    room.addPlayer('Alex', { type: 'emoji', value: '🦊' }, '19-35');
    room.completeOnboarding(room.players[0]!.id);
    room.fillBots(6);
    expect(room.players.length).toBeGreaterThanOrEqual(5);
    expect(room.players.filter((p) => p.isBot).length).toBeGreaterThanOrEqual(4);
    room.playAgain();
    expect(room.phase).toBe('LOBBY');
    expect(room.roomCode).toBe('TEST');
    room.startGame();
    expect(room.phase).toBe('ROLE_REVEAL');
    room.skipTimer();
    expect(room.phase).toBe('MOVEMENT');
  });

  it('awards an Edge token for passing a Mystery Box solo challenge', () => {
    const room = makeRoom(3, 31);
    readyAll(room);
    const solo = room.players[0]!;
    room.placePlayer(room.players[1]!.id, 1, 0);
    room.placePlayer(room.players[2]!.id, -1, 0);
    room.placePlayer(solo.id, 0, 0);
    stayAll(room);
    expect(room.phase).toBe('REVEAL_AND_BOX');
    room.rng = sequenceRng([0.9, 0.1, 0.2, 0.3, 0.4]);
    room.submitMystery(solo.id, 'open');
    if (room.players[1]!.mysteryOffered) room.submitMystery(room.players[1]!.id, 'skip');
    if (room.players[2]!.mysteryOffered) room.submitMystery(room.players[2]!.id, 'skip');
    resolveEncountersPeacefully(room);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const soloGame = room.miniGames.find((g) => g.mode === 'solo' && g.playerIds.includes(solo.id));
    expect(soloGame).toBeTruthy();
    const now = soloGame!.startedAt + 400;
    if (soloGame!.kind === 'trivia') {
      for (let i = 0; i < 2; i++) {
        const view = soloGame!.triviaViews[solo.id]![i]!;
        room.submitMinigame(solo.id, { gameId: soloGame!.id, triviaIndex: view.answer, elapsedMs: 400 }, now);
      }
    } else if (soloGame!.kind === 'estimate') {
      room.submitMinigame(solo.id, { gameId: soloGame!.id, estimateGuess: soloGame!.estimate!.answer }, now);
    } else if (soloGame!.kind === 'memory') {
      for (const tap of soloGame!.memorySequences[solo.id] ?? soloGame!.memorySequence) {
        room.submitMinigame(solo.id, { gameId: soloGame!.id, memoryTap: tap, elapsedMs: 400 }, now);
      }
    } else if (soloGame!.kind === 'math') {
      for (let i = 0; i < soloGame!.mathQuestions.length; i++) {
        room.submitMinigame(solo.id, { gameId: soloGame!.id, mathIndex: soloGame!.mathViews[solo.id]![i]!.answer, elapsedMs: 300 }, now);
      }
    } else if (soloGame!.kind === 'higher_lower') {
      for (const question of soloGame!.higherLowerQuestions) {
        room.submitMinigame(solo.id, { gameId: soloGame!.id, higherLowerPick: question.answer, elapsedMs: 300 }, now);
      }
    } else if (soloGame!.kind === 'hex_tap') {
      room.submitMinigame(solo.id, { gameId: soloGame!.id, hexTapDone: true }, now);
      soloGame!.hexTap!.scores[solo.id] = 10;
      soloGame!.results[solo.id] = 10;
    } else if (soloGame!.kind === 'blind') {
      room.submitMinigame(solo.id, { gameId: soloGame!.id, elapsedMs: 7000 }, now);
    } else if (soloGame!.kind === 'reaction') {
      room.submitMinigame(solo.id, { gameId: soloGame!.id, reactionMs: 180 }, now);
    } else {
      room.submitMinigame(solo.id, { gameId: soloGame!.id, precisionPos: 0.5 }, now);
    }
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(solo.edge).toBe(1);
    expect(solo.lives).toBe(3);
  });
});
