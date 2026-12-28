import { describe, expect, it } from 'vitest';
import { CRAFT_COSTS, craftNeedMessage } from '../shared/gameRules.ts';
import { hexRing } from '../server/src/game/mapGen.ts';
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

function giveCloakResources(player: { resources: { wood: number; food: number; iron: number } }) {
  player.resources = { wood: 1, food: 1, iron: 2 };
}

function movementRoom(playerCount = 3, seed = 17) {
  const room = makeRoom(playerCount, seed);
  readyAll(room);
  expect(room.phase).toBe('MOVEMENT');
  return room;
}

describe('Invisibility Cloak craft', () => {
  it('uses 2 Iron, 1 Wood, and 1 Food and rejects incomplete recipes', () => {
    expect(CRAFT_COSTS.cloak).toEqual({ wood: 1, food: 1, iron: 2 });
    expect(craftNeedMessage(CRAFT_COSTS.cloak)).toBe('Need 1 Wood, 1 Food and 2 Iron');

    const room = movementRoom(2, 41);
    const player = room.players[0]!;
    player.resources = { wood: 1, food: 1, iron: 1 };
    expect(() => room.craft(player.id, 'cloak')).toThrow(/Need 1 Wood, 1 Food and 2 Iron/);
    giveCloakResources(player);
    room.craft(player.id, 'cloak');
    expect(player.resources).toEqual({ wood: 0, food: 0, iron: 0 });
    expect(player.cloakedRound).toBe(room.round);
    expect(room.syncFor(player.id, false).private?.cloaked).toBe(true);
    expect(room.syncFor(player.id, false).private?.prompt.canCraftCloak).toBe(false);
    expect(() => room.craft(player.id, 'cloak')).toThrow(/Already cloaked/);
  });

  it('hides the cloaked token on the host map and keeps it on the cloaked phone', () => {
    const room = movementRoom(3, 19);
    const [cloaked, other] = room.players;
    giveCloakResources(cloaked!);
    room.craft(cloaked!.id, 'cloak');

    const hostView = room.toPublicState().players.find((player) => player.id === cloaked!.id)!;
    expect(hostView.q).toBeNull();
    expect(hostView.r).toBeNull();

    const ownView = room.syncFor(cloaked!.id, false).public.players.find((player) => player.id === cloaked!.id)!;
    expect(ownView.q).toBe(cloaked!.q);
    expect(ownView.r).toBe(cloaked!.r);

    const otherView = room.syncFor(other!.id, false).public.players.find((player) => player.id === cloaked!.id)!;
    expect(otherView.q).toBeNull();
    expect(otherView.r).toBeNull();
  });

  it('lets a cloaked player skip a shared-hex duel for 1 round, then expire', () => {
    const room = movementRoom(3, 23);
    const [a, b, c] = room.players;
    giveCloakResources(a!);
    room.craft(a!.id, 'cloak');
    room.placePlayer(a!.id, 0, 0);
    room.placePlayer(b!.id, 0, 0);
    room.placePlayer(c!.id, 1, 0);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    expect(room.miniGames.some((game) => game.playerIds.includes(a!.id))).toBe(false);
    expect(room.toPublicState().encounters.every((encounter) => !encounter.playerIds.includes(a!.id))).toBe(true);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    expect(room.syncFor(a!.id, false).private?.cloaked).toBe(false);
    readyAll(room);
    expect(room.phase).toBe('MOVEMENT');
    const visible = room.toPublicState().players.find((player) => player.id === a!.id)!;
    expect(visible.q).toBe(a!.q);
    expect(visible.r).toBe(a!.r);

    room.placePlayer(a!.id, 0, 0);
    room.placePlayer(b!.id, 0, 0);
    room.placePlayer(c!.id, 1, -1);
    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    room.expirePhase();
    expect(room.miniGames.some((game) => game.mode === '1v1' && game.playerIds.includes(a!.id) && game.playerIds.includes(b!.id))).toBe(true);
  });

  it('blocks requested duels and Murderer poison against a cloaked player', () => {
    const room = movementRoom(4, 29);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    const cloaked = room.players.find((player) => player.id !== murderer.id)!;
    const challenger = room.players.find((player) => player.id !== murderer.id && player.id !== cloaked.id)!;
    giveCloakResources(cloaked);
    room.craft(cloaked.id, 'cloak');
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(cloaked.id, 0, 0);
    room.placePlayer(challenger.id, 1, 0);
    const leftover = room.players.find((player) => ![murderer.id, cloaked.id, challenger.id].includes(player.id))!;
    room.placePlayer(leftover.id, -1, 0);
    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    expect(() => room.submitPoison(murderer.id, cloaked.id)).toThrow(/cloaked/);
    expect(() => room.requestDuel(challenger.id, cloaked.id)).toThrow(/cannot be challenged/);
    expect(() => room.requestDuel(cloaked.id, challenger.id)).toThrow(/lone player|Cloaked/);
  });

  it('still applies hex collapse to a cloaked player', () => {
    const room = makeRoom(3, 23);
    readyAll(room);
    playPeacefulRound(room);
    expect(room.round).toBe(2);
    readyAll(room);
    const cracking = room.map.find((hex) => hex.cracking)!;
    const victim = room.players[0]!;
    giveCloakResources(victim);
    room.craft(victim.id, 'cloak');
    room.placePlayer(victim.id, cracking.q, cracking.r);
    const livesBefore = victim.lives;
    playPeacefulRound(room);
    expect(room.map.find((hex) => hex.q === cracking.q && hex.r === cracking.r)?.collapsed).toBe(true);
    expect(victim.lives).toBe(livesBefore - 1);
    expect(hexRing(victim.q, victim.r)).toBeLessThan(hexRing(cracking.q, cracking.r) || 1);
  });

  it('still runs Showdown when a final-two player is cloaked', () => {
    const room = makeRoom(2, 88);
    readyAll(room);
    const cloaked = room.players[0]!;
    giveCloakResources(cloaked);
    room.craft(cloaked.id, 'cloak');
    for (const hex of room.map) hex.collapsed = !(hex.q === 0 && hex.r === 0);
    for (const player of room.living()) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    expect(room.miniGames[0]?.playerIds.sort()).toEqual(room.living().map((player) => player.id).sort());
    const scores = Object.fromEntries(room.living().map((player, index) => [player.id, 900 - index * 40]));
    finishMinigamesWithScores(room, scores);
    finishSummary(room);
    expect(room.showdown).toBe(true);
  });

  it('still pulls a cloaked player into Mass Brawl', () => {
    const room = makeRoom(5, 11);
    readyAll(room);
    for (let i = 0; i < 12 && !(room.phase === 'MOVEMENT' && room.activeRoundUp); i++) {
      if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') readyAll(room);
      playPeacefulRound(room);
    }
    expect(room.activeRoundUp).toBeTruthy();
    const box = room.activeRoundUp!;
    const triggerer = room.players[0]!;
    const cloaked = room.players[1]!;
    giveCloakResources(cloaked);
    room.craft(cloaked.id, 'cloak');
    const approach = room.map.find((hex) => {
      if (hex.collapsed || (hex.q === box.q && hex.r === box.r)) return false;
      const dq = hex.q - box.q;
      const dr = hex.r - box.r;
      return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(-dq - dr)) === 1;
    })!;
    room.placePlayer(triggerer.id, approach.q, approach.r);
    const parks = room.map.filter((hex) => !hex.collapsed && !(hex.q === box.q && hex.r === box.r) && !(hex.q === approach.q && hex.r === approach.r));
    room.players.filter((player) => player.id !== triggerer.id).forEach((player, index) => {
      const park = parks[index % parks.length]!;
      room.placePlayer(player.id, park.q, park.r);
    });
    for (const player of room.living()) {
      if (player.id === triggerer.id) room.submitMove(player.id, { q: box.q, r: box.r });
      else room.submitMove(player.id, { q: player.q, r: player.r });
    }
    skipSolos(room);
    expect(cloaked.q).toBe(0);
    expect(cloaked.r).toBe(0);
    resolveEncountersPeacefully(room);
    const centreGame = room.miniGames.find((game) => game.hex?.q === 0 && game.hex?.r === 0);
    expect(centreGame?.playerIds).toContain(cloaked.id);
  });
});
