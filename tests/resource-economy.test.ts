import { describe, expect, it } from 'vitest';
import {
  CRAFT_COSTS,
  bankTradeFeedText,
  canAfford,
  craftNeedMessage,
  formatResourceList,
  playerTradeFeedText,
} from '../shared/gameRules.ts';
import {
  finishMinigamesWithScores,
  makeRoom,
  readyAll,
  resolveEncountersPeacefully,
  skipSolos,
  stayAll,
} from './helpers.ts';

function finishRound(room: ReturnType<typeof makeRoom>) {
  stayAll(room);
  skipSolos(room);
  resolveEncountersPeacefully(room);
  finishMinigamesWithScores(room, {});
}

describe('craft costs', () => {
  it('requires the missing third resource for Shield and Extra Life', () => {
    expect(CRAFT_COSTS.shield).toEqual({ wood: 2, food: 1, iron: 1 });
    expect(CRAFT_COSTS.extraLife).toEqual({ wood: 1, food: 2, iron: 1 });
    expect(CRAFT_COSTS.doubleMove).toEqual({ wood: 1, food: 1, iron: 1 });
    expect(CRAFT_COSTS.cloak).toEqual({ wood: 1, food: 1, iron: 2 });
    expect(canAfford({ wood: 2, food: 0, iron: 1 }, CRAFT_COSTS.shield)).toBe(false);
    expect(canAfford({ wood: 1, food: 2, iron: 0 }, CRAFT_COSTS.extraLife)).toBe(false);
    expect(craftNeedMessage(CRAFT_COSTS.shield)).toBe('Need 2 Wood, 1 Food and 1 Iron');
    expect(craftNeedMessage(CRAFT_COSTS.extraLife)).toBe('Need 1 Wood, 2 Food and 1 Iron');
    expect(formatResourceList({ wood: 2, food: 0, iron: 1 })).toBe('2 Wood and 1 Iron');
    expect(playerTradeFeedText('Alice', 'Bob', { wood: 2, food: 0, iron: 0 }, { wood: 0, food: 0, iron: 1 }))
      .toBe('Alice traded 2 Wood to Bob for 1 Iron.');
    expect(bankTradeFeedText('Alice', 'wood', 'iron')).toBe('Alice traded 3 Wood to the Bank for 1 Iron.');
  });

  it('rejects Shield and Extra Life until the new costs are paid', () => {
    const room = makeRoom(2, 201);
    readyAll(room);
    const player = room.players[0]!;
    player.lives = 3;
    player.resources = { wood: 2, food: 0, iron: 1 };
    expect(() => room.craft(player.id, 'shield')).toThrow(/Need 2 Wood, 1 Food and 1 Iron/);
    player.resources = { wood: 2, food: 1, iron: 1 };
    room.craft(player.id, 'shield');
    expect(player.shields).toBe(1);
    expect(player.resources).toEqual({ wood: 0, food: 0, iron: 0 });

    player.resources = { wood: 1, food: 2, iron: 0 };
    expect(() => room.craft(player.id, 'medkit')).toThrow(/Need 1 Wood, 2 Food and 1 Iron/);
    player.resources = { wood: 1, food: 2, iron: 1 };
    room.craft(player.id, 'medkit');
    expect(player.lives).toBe(4);
    expect(player.resources).toEqual({ wood: 0, food: 0, iron: 0 });
  });
});

describe('round-end hex resources', () => {
  it('awards +1 of the occupied hex resource to each living player at round end', () => {
    const room = makeRoom(3, 202);
    readyAll(room);
    const [woodPlayer, foodPlayer, ironPlayer] = room.players;
    room.placePlayer(woodPlayer!.id, 0, 0);
    room.placePlayer(foodPlayer!.id, 1, 0);
    room.placePlayer(ironPlayer!.id, -1, 0);
    room.map.find((hex) => hex.q === 0 && hex.r === 0)!.tile = 'wood';
    room.map.find((hex) => hex.q === 1 && hex.r === 0)!.tile = 'food';
    room.map.find((hex) => hex.q === -1 && hex.r === 0)!.tile = 'iron';
    const before = room.players.map((player) => ({ ...player.resources }));

    finishRound(room);

    expect(woodPlayer!.resources.wood).toBe(before[0]!.wood + 1);
    expect(foodPlayer!.resources.food).toBe(before[1]!.food + 1);
    expect(ironPlayer!.resources.iron).toBe(before[2]!.iron + 1);
    expect(room.lastSummary.map((event) => event.text)).toEqual(expect.arrayContaining([
      `${woodPlayer!.name} finished the round on Wood and earned +1 Wood.`,
      `${foodPlayer!.name} finished the round on Food and earned +1 Food.`,
      `${ironPlayer!.name} finished the round on Iron and earned +1 Iron.`,
    ]));
    expect(room.toPublicState().roundWashup?.resourceGains).toEqual(expect.arrayContaining([
      { id: woodPlayer!.id, kind: 'wood' },
      { id: foodPlayer!.id, kind: 'food' },
      { id: ironPlayer!.id, kind: 'iron' },
    ]));
    expect(room.syncFor(woodPlayer!.id, false).private?.resources.wood).toBe(woodPlayer!.resources.wood);
    expect(room.syncFor(woodPlayer!.id, false).private?.matchStats?.resourcesGathered.wood).toBe(1);
  });

  it('still awards the hex resource on a revisit after the tile is already revealed', () => {
    const room = makeRoom(2, 203);
    readyAll(room);
    const player = room.players[0]!;
    room.placePlayer(player.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 1, 0);
    const hex = room.map.find((item) => item.q === 0 && item.r === 0)!;
    hex.tile = 'iron';
    hex.revealed = true;
    const before = player.resources.iron;

    finishRound(room);

    expect(player.resources.iron).toBe(before + 1);
  });

  it('stacks first-reveal loot with the round-end hex payout', () => {
    const room = makeRoom(3, 205);
    readyAll(room);
    const mover = room.players[0]!;
    room.placePlayer(mover.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 1, 0);
    room.placePlayer(room.players[2]!.id, -1, 0);
    const dest = room.map.find((hex) => hex.q === 0 && hex.r === -1)!;
    dest.tile = 'food';
    dest.revealed = false;
    dest.collapsed = false;
    const before = mover.resources.food;

    room.submitMove(mover.id, { q: dest.q, r: dest.r });
    room.submitMove(room.players[1]!.id, { q: 1, r: 0 });
    room.submitMove(room.players[2]!.id, { q: -1, r: 0 });
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});

    expect(mover.resources.food).toBe(before + 2);
  });

  it('does not award round-end resources to eliminated players or Out hexes', () => {
    const room = makeRoom(3, 204);
    readyAll(room);
    const [alive, fallen, pushed] = room.players;
    room.placePlayer(alive!.id, 0, 0);
    room.placePlayer(fallen!.id, 1, 0);
    room.placePlayer(pushed!.id, -1, 0);
    room.map.find((hex) => hex.q === 0 && hex.r === 0)!.tile = 'wood';
    room.map.find((hex) => hex.q === 1 && hex.r === 0)!.tile = 'food';
    const cracking = room.map.find((hex) => hex.q === -1 && hex.r === 0)!;
    cracking.tile = 'iron';
    cracking.cracking = true;
    cracking.collapsed = false;
    fallen!.isAlive = false;
    fallen!.lives = 0;
    const aliveBefore = { ...alive!.resources };
    const fallenBefore = { ...fallen!.resources };
    const pushedBefore = { ...pushed!.resources };

    finishRound(room);

    expect(alive!.resources.wood).toBe(aliveBefore.wood + 1);
    expect(fallen!.resources).toEqual(fallenBefore);
    expect(pushed!.isAlive).toBe(true);
    expect(cracking.collapsed).toBe(true);
    expect(pushed!.q === -1 && pushed!.r === 0).toBe(false);
    const dest = room.map.find((hex) => hex.q === pushed!.q && hex.r === pushed!.r)!;
    expect(dest.collapsed).toBe(false);
    expect(pushed!.resources[dest.tile]).toBe(pushedBefore[dest.tile] + 1);
    expect(room.toPublicState().roundWashup?.resourceGains?.some((gain) => gain.id === fallen!.id)).toBe(false);
    expect(room.lastSummary.some((event) => event.text.includes(`${pushed!.name} finished the round on Iron`))).toBe(false);
  });
});
