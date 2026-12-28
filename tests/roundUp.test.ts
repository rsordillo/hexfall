import { describe, expect, it } from 'vitest';
import { hexBoardLabel } from '../server/src/game/mapGen.ts';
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

function livingOn(room: ReturnType<typeof makeRoom>, q: number, r: number) {
  return room.living().filter((player) => player.q === q && player.r === r);
}

function advanceToMovement(room: ReturnType<typeof makeRoom>) {
  if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') readyAll(room);
}

function playUntilRoundUp(room: ReturnType<typeof makeRoom>, maxRounds = 12) {
  for (let i = 0; i < maxRounds; i++) {
    advanceToMovement(room);
    if (room.phase === 'MOVEMENT' && room.activeRoundUp) return room.activeRoundUp;
    playPeacefulRound(room);
  }
  throw new Error('Mass Brawl box never appeared');
}

describe('Mass Brawl mystery boxes', () => {
  it('schedules two distinct spawn rounds and never shows two boxes at once', () => {
    const room = makeRoom(6, 21);
    expect(room.includeMassBrawl).toBe(true);
    expect(room.toPublicState().includeMassBrawl).toBe(true);
    expect(room.roundUpSpawnRounds).toHaveLength(2);
    expect(room.roundUpSpawnRounds[0]).toBeGreaterThanOrEqual(2);
    expect(room.roundUpSpawnRounds[0]).toBeLessThanOrEqual(4);
    expect(room.roundUpSpawnRounds[1]).toBeGreaterThan(room.roundUpSpawnRounds[0]!);
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      advanceToMovement(room);
      const boxes = room.toPublicState().map.filter((hex) => hex.roundUp);
      expect(boxes.length).toBeLessThanOrEqual(1);
      if (boxes[0]) {
        expect(boxes[0].q === 0 && boxes[0].r === 0).toBe(false);
        expect(boxes[0].collapsed).toBe(false);
        expect(livingOn(room, boxes[0].q, boxes[0].r)).toHaveLength(0);
        seen.add(`${room.round}:${boxes[0].q},${boxes[0].r}`);
      }
      playPeacefulRound(room);
      if (room.phase === 'GAME_OVER') break;
    }
    expect(room.roundUpSpawnedCount).toBeGreaterThanOrEqual(1);
    expect(seen.size).toBeGreaterThanOrEqual(1);
  });

  it('spawns on an empty uncollapsed non-centre hex and announces it', () => {
    const room = makeRoom(5, 8);
    readyAll(room);
    const box = playUntilRoundUp(room);
    const hex = room.map.find((item) => item.q === box.q && item.r === box.r)!;
    expect(hex.collapsed).toBe(false);
    expect(box.q === 0 && box.r === 0).toBe(false);
    expect(livingOn(room, box.q, box.r)).toHaveLength(0);
    const pub = room.toPublicState();
    expect(pub.map.find((item) => item.q === box.q && item.r === box.r)?.roundUp).toBe(true);
    expect(pub.roundUpBanner).toMatch(/Mass Brawl box/);
    expect(room.damageFeed.some((event) => event.kind === 'mystery' && event.text.includes('Mass Brawl box appeared'))).toBe(true);
    expect(hexBoardLabel(box.q, box.r)).toBeTruthy();
  });

  it('pulls every other living player to the centre and leaves the triggerer out of the brawl', () => {
    const room = makeRoom(5, 11);
    readyAll(room);
    playUntilRoundUp(room);
    const box = room.activeRoundUp!;
    const triggerer = room.players[0]!;
    const others = room.players.filter((player) => player.id !== triggerer.id);
    const approach = room.map.find((hex) => {
      if (hex.collapsed || (hex.q === box.q && hex.r === box.r)) return false;
      const dq = hex.q - box.q;
      const dr = hex.r - box.r;
      return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(-dq - dr)) === 1;
    })!;
    room.placePlayer(triggerer.id, approach.q, approach.r);
    const parks = room.map.filter((hex) => !hex.collapsed && !(hex.q === box.q && hex.r === box.r) && !(hex.q === approach.q && hex.r === approach.r));
    others.forEach((player, index) => {
      const park = parks[index % parks.length]!;
      room.placePlayer(player.id, park.q, park.r);
    });
    for (const player of room.living()) {
      if (player.id === triggerer.id) room.submitMove(player.id, { q: box.q, r: box.r });
      else room.submitMove(player.id, { q: player.q, r: player.r });
    }
    skipSolos(room);
    expect(triggerer.q).toBe(box.q);
    expect(triggerer.r).toBe(box.r);
    expect(others.every((player) => player.q === 0 && player.r === 0)).toBe(true);
    expect(room.activeRoundUp).toBeNull();
    expect(room.roundUpTriggeredCount).toBe(1);
    expect(room.damageFeed.some((event) => event.text.startsWith('Mass Brawl!'))).toBe(true);
    expect(room.toPublicState().roundUpBanner).toMatch(/Mass Brawl!/);
    resolveEncountersPeacefully(room);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const centreGame = room.miniGames.find((game) => game.hex?.q === 0 && game.hex?.r === 0);
    expect(centreGame).toBeTruthy();
    expect(centreGame!.playerIds.sort()).toEqual(others.map((player) => player.id).sort());
    expect(centreGame!.playerIds).not.toContain(triggerer.id);
    expect(centreGame!.mode === 'brawl' || centreGame!.mode === '1v1').toBe(true);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
  });

  it('picks one triggerer when two players land on the box together', () => {
    const room = makeRoom(5, 19);
    readyAll(room);
    playUntilRoundUp(room);
    const box = room.activeRoundUp!;
    const a = room.players[0]!;
    const b = room.players[1]!;
    const rest = room.players.slice(2);
    const neighbours = room.map.filter((hex) => !hex.collapsed && !(hex.q === box.q && hex.r === box.r));
    room.placePlayer(a.id, neighbours[0]!.q, neighbours[0]!.r);
    room.placePlayer(b.id, neighbours[1]!.q, neighbours[1]!.r);
    rest.forEach((player, index) => {
      const hex = neighbours[index + 2] ?? neighbours[0]!;
      room.placePlayer(player.id, hex.q, hex.r);
    });
    // Force both onto the box by placing them adjacent if possible, otherwise snap them there after stay.
    room.placePlayer(a.id, box.q, box.r);
    room.placePlayer(b.id, box.q, box.r);
    stayAll(room);
    skipSolos(room);
    const onBox = livingOn(room, box.q, box.r);
    expect(onBox).toHaveLength(1);
    expect(room.living().filter((player) => player.id !== onBox[0]!.id).every((player) => player.q === 0 && player.r === 0)).toBe(true);
    expect(room.roundUpTriggeredCount).toBe(1);
  });

  it('clears a Mass Brawl box if its hex collapses before anyone steps on it', () => {
    const room = makeRoom(6, 4);
    readyAll(room);
    playUntilRoundUp(room);
    const box = { ...room.activeRoundUp! };
    const hex = room.map.find((item) => item.q === box.q && item.r === box.r)!;
    hex.cracking = true;
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    expect(room.map.find((item) => item.q === box.q && item.r === box.r)?.collapsed).toBe(true);
    expect(room.toPublicState().map.some((item) => item.roundUp && item.q === box.q && item.r === box.r)).toBe(false);
    expect(room.activeRoundUp?.q === box.q && room.activeRoundUp?.r === box.r).toBeFalsy();
  });
});
