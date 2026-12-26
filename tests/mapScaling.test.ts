import { describe, expect, it } from 'vitest';
import {
  crackingDropCount,
  generateMap,
  hexKey,
  hexRing,
  onlyCentreRemains,
  remainingConnectedFromCentre,
  selectCrackingTiles,
  spawnPositions,
} from '../server/src/game/mapGen.ts';
import { createRng } from '../server/src/game/rng.ts';
import { makeRoom, playPeacefulRound, readyAll } from './helpers.ts';

function activeCount(room: ReturnType<typeof makeRoom>): number {
  return room.map.filter((h) => !h.collapsed).length;
}

function crackingKeys(room: ReturnType<typeof makeRoom>): string[] {
  return room.map.filter((h) => h.cracking).map((h) => hexKey(h.q, h.r));
}

describe('player-count map scaling', () => {
  it('starts 2-5 players on the 7-hex inner board with inner-ring spawns', () => {
    for (const count of [2, 3, 5]) {
      const room = makeRoom(count, 10 + count);
      expect(activeCount(room)).toBe(7);
      expect(room.map.filter((h) => h.ring === 2).every((h) => h.collapsed)).toBe(true);
      expect(room.map.filter((h) => !h.collapsed).every((h) => hexRing(h.q, h.r) <= 1)).toBe(true);
      for (const player of room.players) {
        expect(hexRing(player.q, player.r)).toBe(1);
      }
      const pub = room.toPublicState();
      expect(pub.map.filter((h) => !h.collapsed)).toHaveLength(7);
    }
    for (const pos of spawnPositions(5, createRng(8))) {
      expect(hexRing(pos.q, pos.r)).toBe(1);
    }
  });

  it('starts 6-20 players on the full 19-hex board', () => {
    for (const count of [6, 10, 11, 15, 16, 20]) {
      const room = makeRoom(count, 20 + count);
      expect(activeCount(room)).toBe(19);
      expect(room.map.every((h) => !h.collapsed)).toBe(true);
    }
  });

  it('uses the four cracking-drop brackets from the starting player count', () => {
    expect(crackingDropCount(4, 1, 4)).toBe(0);
    expect(crackingDropCount(4, 2, 4)).toBe(1);
    expect(crackingDropCount(8, 2, 8)).toBe(3);
    expect(crackingDropCount(12, 2, 12)).toBe(2);
    expect(crackingDropCount(18, 2, 18)).toBe(0);
    expect(crackingDropCount(18, 3, 18)).toBe(2);
    expect(crackingDropCount(18, 4, 10)).toBe(3);
  });

  it('cracks 1 tile from round 2 in a 2-5 player match', () => {
    const room = makeRoom(4, 31);
    readyAll(room);
    expect(crackingKeys(room)).toHaveLength(0);
    playPeacefulRound(room);
    expect(room.round).toBe(2);
    expect(crackingKeys(room)).toHaveLength(1);
    expect(room.map.find((h) => h.cracking)?.ring).toBe(1);
  });

  it('cracks 3 tiles from round 2 in a 6-10 player match', () => {
    const room = makeRoom(8, 41);
    readyAll(room);
    expect(crackingKeys(room)).toHaveLength(0);
    playPeacefulRound(room);
    expect(room.round).toBe(2);
    expect(crackingKeys(room)).toHaveLength(3);
    expect(room.map.filter((h) => h.cracking).every((h) => h.ring === 2)).toBe(true);
  });

  it('cracks 2 tiles from round 2 in an 11-15 player match', () => {
    const room = makeRoom(12, 51);
    readyAll(room);
    playPeacefulRound(room);
    expect(room.round).toBe(2);
    expect(crackingKeys(room)).toHaveLength(2);
  });

  it('waits until round 3 for 16-20 players, then ramps to 3 drops at 10 living players', () => {
    const room = makeRoom(16, 61);
    readyAll(room);
    playPeacefulRound(room);
    expect(room.round).toBe(2);
    expect(crackingKeys(room)).toHaveLength(0);
    playPeacefulRound(room);
    expect(room.round).toBe(3);
    expect(crackingKeys(room)).toHaveLength(2);

    for (const player of room.players.slice(10)) {
      player.isAlive = false;
      player.lives = 0;
    }
    playPeacefulRound(room);
    expect(room.living()).toHaveLength(10);
    expect(crackingKeys(room)).toHaveLength(3);
  });
});

describe('cracking collapse and connectivity', () => {
  it('shows a 1-round cracking warning, then damages and pushes a stranded player', () => {
    const room = makeRoom(3, 71);
    readyAll(room);
    playPeacefulRound(room);
    const cracking = room.map.find((h) => h.cracking)!;
    expect(cracking).toBeTruthy();
    expect(room.toPublicState().map.find((h) => h.q === cracking.q && h.r === cracking.r)?.cracking).toBe(true);

    const victim = room.players[0]!;
    room.placePlayer(victim.id, cracking.q, cracking.r);
    const lives = victim.lives;
    playPeacefulRound(room);

    expect(victim.lives).toBe(lives - 1);
    expect(room.lastSummary.some((e) => e.kind === 'collapse')).toBe(true);
    expect(room.map.find((h) => h.q === cracking.q && h.r === cracking.r)?.collapsed).toBe(true);
    expect(room.map.find((h) => h.q === victim.q && h.r === victim.r)?.collapsed).toBe(false);
    expect(victim.q === 0 && victim.r === 0).toBe(true);
  });

  it('lets a shield block cracking collapse damage', () => {
    const room = makeRoom(3, 73);
    readyAll(room);
    playPeacefulRound(room);
    const cracking = room.map.find((h) => h.cracking)!;
    const victim = room.players[0]!;
    victim.inventory.shield = 1;
    victim.shields = 1;
    victim.shieldArmed = true;
    room.placePlayer(victim.id, cracking.q, cracking.r);
    playPeacefulRound(room);
    expect(victim.lives).toBe(3);
    expect(victim.shields).toBe(0);
    expect(room.lastSummary.some((e) => e.kind === 'shield')).toBe(true);
  });

  it('never marks the Centre Sanctuary and keeps remaining tiles connected across 120 seeds', () => {
    for (let seed = 1; seed <= 120; seed++) {
      const map = generateMap(createRng(seed), seed % 2 === 0 ? 4 : 9);
      const rng = createRng(seed + 99);
      for (let step = 0; step < 18; step++) {
        if (onlyCentreRemains(map)) break;
        const n = seed % 2 === 0 ? 1 : 3;
        const chosen = selectCrackingTiles(map, n, rng);
        expect(chosen.every((h) => !(h.q === 0 && h.r === 0))).toBe(true);
        const doomed = chosen.map((h) => hexKey(h.q, h.r));
        expect(remainingConnectedFromCentre(map, doomed)).toBe(true);
        for (const hex of chosen) {
          hex.collapsed = true;
          hex.cracking = false;
        }
        expect(remainingConnectedFromCentre(map)).toBe(true);
      }
    }
  });

  it('enters Sudden Death when only the Centre Sanctuary remains', () => {
    const room = makeRoom(3, 81);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);

    for (let i = 0; i < 12 && !room.isSuddenDeath(); i++) {
      playPeacefulRound(room);
      for (const player of room.living()) room.placePlayer(player.id, 0, 0);
    }

    expect(room.isSuddenDeath()).toBe(true);
    expect(onlyCentreRemains(room.map)).toBe(true);
    expect(room.toPublicState().suddenDeath).toBe(true);
    expect(room.living().every((p) => p.q === 0 && p.r === 0)).toBe(true);
    expect(room.map.filter((h) => h.cracking)).toHaveLength(0);
  });
});
