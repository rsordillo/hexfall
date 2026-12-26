import { describe, expect, it } from 'vitest';
import { MAX_MYSTERY_BOXES } from '../server/src/game/mysteryBox.ts';
import { finishSummary, makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';

function placeApart(room: ReturnType<typeof makeRoom>) {
  room.placePlayer(room.players[0]!.id, 0, 0);
  room.placePlayer(room.players[1]!.id, 1, 0);
  if (room.players[2]) room.placePlayer(room.players[2]!.id, -1, 0);
}

describe('playtest fixes', () => {
  it('starts a 1v1 every time two living players share a hex', () => {
    const room = makeRoom(2, 77);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') {
      const murderer = room.players.find((player) => player.role === 'MURDERER' && player.isAlive);
      if (murderer) {
        try { room.skipPoison(murderer.id); } catch { /* optional */ }
      }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    }
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames).toHaveLength(1);
    expect(room.miniGames[0]?.mode).toBe('1v1');
    expect(room.miniGames[0]?.playerIds.sort()).toEqual(room.players.map((player) => player.id).sort());
    for (const player of room.players) {
      expect(room.syncFor(player.id, false).private?.prompt.type).toBe('minigame');
      expect(room.syncFor(player.id, false).private?.prompt.miniGame?.kind).toBeTruthy();
    }
  });

  it('starts a free-for-all every time three living players share a hex', () => {
    const room = makeRoom(3, 78);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames[0]?.mode).toBe('ffa');
    expect(room.miniGames[0]?.playerIds).toHaveLength(3);
  });

  it('caps Mystery Boxes at two per player and only offers them alone on an empty hex', () => {
    const room = makeRoom(3, 79);
    readyAll(room);
    placeApart(room);
    stayAll(room);
    expect(room.players.every((player) => player.mysteryOffered)).toBe(true);
    expect(room.players.every((player) => player.mysteryBoxesUsed === 1)).toBe(true);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    finishSummary(room);
    readyAll(room, 8_000);
    placeApart(room);
    stayAll(room, 9_000);
    expect(room.players.every((player) => player.mysteryOffered)).toBe(true);
    expect(room.players.every((player) => player.mysteryBoxesUsed === MAX_MYSTERY_BOXES)).toBe(true);
    skipSolos(room, 10_000);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(19_000);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(30_000);
    finishSummary(room, 31_000);
    readyAll(room, 32_000);
    placeApart(room);
    stayAll(room, 33_000);
    expect(room.players.every((player) => player.mysteryOffered)).toBe(false);
    expect(room.syncFor(room.players[0]!.id, false).private?.prompt.type).not.toBe('mystery');
  });

  it('does not offer a Mystery Box on a first-visit resource hex or a contested hex', () => {
    const room = makeRoom(3, 80);
    readyAll(room);
    for (const hex of room.map) {
      hex.revealed = hex.q === 0 && hex.r === 0;
      hex.tile = hex.q === 0 && hex.r === 0 ? 'safe' : 'wood';
      hex.danger = false;
    }
    room.placePlayer(room.players[0]!.id, 1, 0);
    room.placePlayer(room.players[1]!.id, -1, 0);
    room.placePlayer(room.players[2]!.id, 0, 1);
    stayAll(room);
    expect(room.players.every((player) => player.mysteryOffered)).toBe(false);

    const contested = makeRoom(3, 81);
    readyAll(contested);
    contested.placePlayer(contested.players[0]!.id, 0, 0);
    contested.placePlayer(contested.players[1]!.id, 0, 0);
    contested.placePlayer(contested.players[2]!.id, 1, 0);
    stayAll(contested);
    expect(contested.players[0]!.mysteryOffered).toBe(false);
    expect(contested.players[1]!.mysteryOffered).toBe(false);
  });

  it('always sends an active Mystery Box prompt with Flip and Skip available', () => {
    const room = makeRoom(3, 82);
    readyAll(room);
    placeApart(room);
    stayAll(room);
    const solo = room.players[0]!;
    const priv = room.syncFor(solo.id, false).private;
    expect(priv?.prompt.type).toBe('mystery');
    expect(priv?.submittedMystery).toBe(false);
    expect(priv?.mysteryChoice).toBeNull();
    expect(priv?.mysteryOutcome).toBeNull();
    expect(priv?.mysteryBoxesUsed).toBe(1);
    expect(priv?.mysteryBoxesMax).toBe(2);
    room.submitMystery(solo.id, 'flip');
    expect(room.syncFor(solo.id, false).private?.submittedMystery).toBe(true);
    expect(['resources', 'challenge']).toContain(room.syncFor(solo.id, false).private?.mysteryOutcome);
  });

  it('records each player previous hex after movement resolves', () => {
    const room = makeRoom(3, 84);
    readyAll(room);
    const mover = room.players[0]!;
    room.placePlayer(mover.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 1, 0);
    room.placePlayer(room.players[2]!.id, -1, 0);
    const start = { q: 0, r: 0 };
    const dest = room.syncFor(mover.id, false).private?.prompt.legalMoves?.find((hex) => hex.q !== start.q || hex.r !== start.r);
    expect(dest).toBeTruthy();
    room.submitMove(mover.id, dest!);
    room.submitMove(room.players[1]!.id, { q: 1, r: 0 });
    room.submitMove(room.players[2]!.id, { q: -1, r: 0 });
    expect(room.phase).toBe('REVEAL_AND_BOX');
    const pub = room.toPublicState().players.find((player) => player.id === mover.id);
    expect(pub?.prevQ).toBe(start.q);
    expect(pub?.prevR).toBe(start.r);
    expect(pub?.q).toBe(dest!.q);
    expect(pub?.r).toBe(dest!.r);
    expect(room.toPublicState().players.find((player) => player.id === room.players[1]!.id)?.prevQ).toBe(1);
  });

  it('keeps shared-hex encounter timing the same whether or not poison is available', () => {
    const shared = makeRoom(3, 85);
    readyAll(shared);
    shared.placePlayer(shared.players[0]!.id, 0, 0);
    shared.placePlayer(shared.players[1]!.id, 0, 0);
    shared.placePlayer(shared.players[2]!.id, 1, 0);
    stayAll(shared);
    skipSolos(shared);
    expect(shared.phase).toBe('ENCOUNTER_DECISION');
    const sharedEnds = shared.phaseEndsAt;

    const murderer = shared.players.find((player) => player.role === 'MURDERER' && player.isAlive)!;
    try { shared.skipPoison(murderer.id); } catch { /* optional */ }
    expect(shared.phase).toBe('ENCOUNTER_DECISION');
    expect(shared.phaseEndsAt).toBe(sharedEnds);

    const solo = makeRoom(3, 86);
    readyAll(solo);
    solo.placePlayer(solo.players[0]!.id, 0, 0);
    solo.placePlayer(solo.players[1]!.id, 1, 0);
    solo.placePlayer(solo.players[2]!.id, -1, 0);
    stayAll(solo);
    skipSolos(solo);
    if (solo.phase === 'ENCOUNTER_DECISION') {
      expect(solo.phaseEndsAt! - solo.phaseStartedAt!).toBeLessThan(sharedEnds! - shared.phaseStartedAt!);
    }
  });

  it('explains the Murderer on the role reveal prompt', () => {
    const room = makeRoom(3, 83);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    const survivor = room.players.find((player) => player.role === 'SURVIVOR')!;
    expect(room.syncFor(murderer.id, false).private?.prompt.message).toMatch(/Murderer/);
    expect(room.syncFor(murderer.id, false).private?.prompt.message).toMatch(/poison/i);
    expect(room.syncFor(survivor.id, false).private?.prompt.message).toMatch(/secret Murderer/);
    expect(room.syncFor(survivor.id, false).private?.prompt.message).toMatch(/Accuse/);
  });
});
