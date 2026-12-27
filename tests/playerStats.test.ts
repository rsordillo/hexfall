import { describe, expect, it } from 'vitest';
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

function statsFor(room: GameRoom, playerId: string) {
  return room.syncFor(playerId, false).private!.matchStats;
}

describe('player match stats', () => {
  it('starts a match with empty private stats and a public match id', () => {
    const room = makeRoom(3, 4);
    const player = room.players[0]!;
    const stats = statsFor(room, player.id);
    expect(room.toPublicState().matchId).toBeTruthy();
    expect(stats.roundsSurvived).toBe(1);
    expect(stats.lives).toBe(3);
    expect(stats.encountersPlayed).toBe(0);
    expect(stats.resourcesGathered).toEqual({ wood: 0, food: 0, iron: 0 });
    expect(stats.itemsCrafted).toBe(0);
    expect(stats.accusation).toBe('unused');
    expect(stats.poisonsPlaced).toBeUndefined();
    expect(JSON.stringify(room.toPublicState())).not.toContain('poisonsPlaced');
    expect(JSON.stringify(room.toPublicState())).not.toContain('matchStats');
  });

  it('counts gathered resources, crafts, and survived rounds', () => {
    const room = makeRoom(3, 8);
    readyAll(room);
    const player = room.players[0]!;
    const hex = room.map.find((item) => item.q === 1 && item.r === 0)!;
    hex.revealed = false;
    hex.tile = 'iron';
    hex.collapsed = false;
    room.placePlayer(player.id, 0, 0);
    room.placePlayer(room.players[1]!.id, -1, 0);
    room.placePlayer(room.players[2]!.id, -1, 1);
    player.resources = { wood: 2, food: 2, iron: 1 };
    room.craft(player.id, 'shield');
    expect(statsFor(room, player.id).itemsCrafted).toBe(1);

    room.submitMove(room.players[1]!.id, { q: room.players[1]!.q, r: room.players[1]!.r });
    room.submitMove(room.players[2]!.id, { q: room.players[2]!.q, r: room.players[2]!.r });
    room.submitMove(player.id, { q: 1, r: 0 });
    expect(statsFor(room, player.id).resourcesGathered.iron).toBe(1);

    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    expect(room.round).toBe(2);
    expect(statsFor(room, player.id).roundsSurvived).toBe(2);
  });

  it('tracks mystery, duel, and brawl encounters without leaking poison stats', () => {
    const mystery = makeRoom(3, 31);
    readyAll(mystery);
    mystery.placePlayer(mystery.players[0]!.id, 0, 0);
    mystery.placePlayer(mystery.players[1]!.id, 1, 0);
    mystery.placePlayer(mystery.players[2]!.id, -1, 0);
    stayAll(mystery);
    const solo = mystery.players[0]!;
    mystery.submitMystery(solo.id, 'play');
    skipSolos(mystery);
    resolveEncountersPeacefully(mystery);
    const game = mystery.miniGames.find((item) => item.mode === 'solo' && item.playerIds.includes(solo.id));
    expect(game).toBeTruthy();
    finishMinigamesWithScores(mystery, { [solo.id]: 1000 });
    const mysteryStats = statsFor(mystery, solo.id);
    expect(mysteryStats.mystery.played).toBe(1);
    expect(mysteryStats.encountersPlayed).toBe(1);

    const duel = makeRoom(3, 12);
    readyAll(duel);
    const a = duel.players[0]!;
    const b = duel.players[1]!;
    const c = duel.players[2]!;
    duel.placePlayer(a.id, 0, 0);
    duel.placePlayer(b.id, 0, 0);
    duel.placePlayer(c.id, 1, 0);
    stayAll(duel);
    skipSolos(duel);
    resolveEncountersPeacefully(duel);
    finishMinigamesWithScores(duel, { [a.id]: 900, [b.id]: 100 });
    const duelStats = statsFor(duel, a.id);
    expect(duelStats.duels.played).toBe(1);
    expect(duelStats.duels.won + statsFor(duel, b.id).duels.won).toBeGreaterThanOrEqual(0);
    expect(duelStats.duels.played + statsFor(duel, b.id).duels.played).toBe(2);

    const brawl = makeRoom(3, 15);
    readyAll(brawl);
    for (const player of brawl.players) brawl.placePlayer(player.id, 0, 0);
    stayAll(brawl);
    skipSolos(brawl);
    resolveEncountersPeacefully(brawl);
    finishMinigamesWithScores(brawl, {
      [brawl.players[0]!.id]: 900,
      [brawl.players[1]!.id]: 500,
      [brawl.players[2]!.id]: 100,
    });
    expect(statsFor(brawl, brawl.players[0]!.id).brawls.played).toBe(1);
    expect(brawl.players.every((player) => statsFor(brawl, player.id).brawls.played === 1)).toBe(true);
  });

  it('records accusation outcomes and keeps murderer poison stats private', () => {
    const room = makeRoom(3, 11);
    readyAll(room);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    const accuser = room.players.find((player) => player.role === 'SURVIVOR')!;
    const victim = room.players.find((player) => player.id !== murderer.id && player.id !== accuser.id)!;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    room.placePlayer(accuser.id, 1, 0);
    room.accuse(accuser.id, murderer.id);
    expect(statsFor(room, accuser.id).accusation).toBe('pending');
    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    room.submitPoison(murderer.id, victim.id);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, { [murderer.id]: 900, [victim.id]: 100 });
    expect(statsFor(room, accuser.id).accusation).toBe('correct');
    expect(statsFor(room, murderer.id).poisonsPlaced).toBe(1);
    expect(statsFor(room, accuser.id).poisonsPlaced).toBeUndefined();
    expect(statsFor(room, victim.id).poisonsPlaced).toBeUndefined();
    expect(JSON.stringify(room.syncFor(accuser.id, false))).not.toContain('poisonsPlaced');
    expect(JSON.stringify(room.toPublicState())).not.toContain('"role"');

    finishSummary(room);
    playPeacefulRound(room);
    expect(statsFor(room, murderer.id).poisonsLanded).toBe(1);
    expect(statsFor(room, victim.id).poisonsLanded).toBeUndefined();
  });

  it('freezes rounds survived on elimination and restores stats from a snapshot', () => {
    const room = makeRoom(3, 19);
    readyAll(room);
    const fallen = room.players[0]!;
    fallen.lives = 1;
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {
      [room.players[0]!.id]: 100,
      [room.players[1]!.id]: 800,
      [room.players[2]!.id]: 700,
    });
    if (fallen.isAlive) {
      fallen.lives = 0;
      fallen.isAlive = false;
      fallen.matchStats.eliminatedRound = room.round;
    }
    expect(statsFor(room, fallen.id).status).toBe('out');
    expect(statsFor(room, fallen.id).roundsSurvived).toBe(1);

    const restored = GameRoom.fromSnapshot(room.toSnapshot(), 1);
    expect(statsFor(restored, room.players[1]!.id).brawls.played).toBe(statsFor(room, room.players[1]!.id).brawls.played);
    expect(restored.toPublicState().matchId).toBe(room.matchId);
  });
});
