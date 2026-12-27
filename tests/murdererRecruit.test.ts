import { describe, expect, it } from 'vitest';
import {
  finishMinigamesWithScores,
  makeRoom,
  readyAll,
  resolveEncountersPeacefully,
  skipSolos,
  stayAll,
} from './helpers.ts';

describe('Murderer assignment and Recruit', () => {
  it('does not assign a Murderer with 2 or 3 players', () => {
    for (const count of [2, 3]) {
      const room = makeRoom(count, 5 + count);
      expect(room.players.every((player) => player.role === 'SURVIVOR')).toBe(true);
      expect(room.murdererId).toBeNull();
      expect(room.toPublicState().hasMurderer).toBe(false);
      expect(room.syncFor(room.players[0]!.id, false).private?.prompt.message ?? '').not.toMatch(/secret Murderer/);
      readyAll(room);
      const survivor = room.players[0]!;
      const priv = room.syncFor(survivor.id, false).private!;
      expect(priv.prompt.canAccuse).toBeFalsy();
      expect(() => room.accuse(survivor.id, room.players[1]!.id)).toThrow(/no Murderer/);
    }
  });

  it('assigns exactly one Murderer with 4 or more players', () => {
    const room = makeRoom(4, 12);
    expect(room.players.filter((player) => player.role === 'MURDERER')).toHaveLength(1);
    expect(room.murdererId).toBeTruthy();
    expect(room.toPublicState().hasMurderer).toBe(true);
  });

  it('lets Extra Life reach 4 lives so Recruit is reachable', () => {
    const room = makeRoom(8, 3);
    readyAll(room);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    expect(murderer.lives).toBe(3);
    murderer.resources = { wood: 1, food: 2, iron: 1 };
    room.craft(murderer.id, 'medkit');
    expect(murderer.lives).toBe(4);
  });

  it('offers Recruit only at 4 lives in 8+ player games, once, and keeps Survivor state private', () => {
    const small = makeRoom(7, 9);
    readyAll(small);
    const smallMurderer = small.players.find((player) => player.role === 'MURDERER')!;
    smallMurderer.lives = 4;
    expect(small.syncFor(smallMurderer.id, false).private?.canRecruit).toBeFalsy();

    const room = makeRoom(8, 9);
    readyAll(room);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    const recruit = room.players.find((player) => player.role === 'SURVIVOR')!;
    const other = room.players.find((player) => player.role === 'SURVIVOR' && player.id !== recruit.id)!;
    expect(room.syncFor(murderer.id, false).private?.canRecruit).toBeFalsy();
    murderer.lives = 4;
    const murdererPriv = room.syncFor(murderer.id, false).private!;
    expect(murdererPriv.canRecruit).toBe(true);
    expect(murdererPriv.recruitTargets?.some((target) => target.id === recruit.id)).toBe(true);
    expect(room.syncFor(recruit.id, false).private?.canRecruit).toBeUndefined();
    expect(room.syncFor(recruit.id, false).private?.fellowMurderers).toBeUndefined();
    expect(JSON.stringify(room.syncFor(other.id, false).private)).not.toContain('fellowMurderers');
    expect(JSON.stringify(room.toPublicState())).not.toContain('recruitUsed');

    room.recruit(murderer.id, recruit.id);
    expect(recruit.role).toBe('MURDERER');
    expect(room.recruitUsed).toBe(true);
    expect(() => room.recruit(murderer.id, other.id)).toThrow(/not available/);

    const recruitedPriv = room.syncFor(recruit.id, false).private!;
    expect(recruitedPriv.role).toBe('MURDERER');
    expect(recruitedPriv.recruitmentNotice).toContain(murderer.name);
    expect(recruitedPriv.recruitedBy?.id).toBe(murderer.id);
    expect(recruitedPriv.fellowMurderers?.some((item) => item.id === murderer.id)).toBe(true);
    expect(room.syncFor(murderer.id, false).private?.fellowMurderers?.some((item) => item.id === recruit.id)).toBe(true);
    expect(room.syncFor(other.id, false).private?.fellowMurderers).toBeUndefined();
    expect(room.syncFor(other.id, false).private?.recruitmentNotice).toBeUndefined();
    expect(JSON.stringify(room.syncFor(other.id, false).private)).not.toContain('recruitmentNotice');
    expect(JSON.stringify(room.syncFor(other.id, false).private)).not.toContain('fellowMurderers');
  });

  it('treats accusing either Murderer as correct and reveals both at Game Over', () => {
    const room = makeRoom(8, 15);
    readyAll(room);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    const recruit = room.players.find((player) => player.role === 'SURVIVOR')!;
    const accuser = room.players.find((player) => player.role === 'SURVIVOR' && player.id !== recruit.id)!;
    murderer.lives = 4;
    room.recruit(murderer.id, recruit.id);
    accuser.lives = 2;
    room.accuse(accuser.id, recruit.id);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(accuser.matchStats.accusation).toBe('correct');
    expect(recruit.lives).toBe(2);

    for (const player of room.living()) {
      if (player.id !== murderer.id) {
        player.lives = 0;
        player.isAlive = false;
      }
    }
    murderer.lives = 1;
    room.winnerId = murderer.id;
    room.phase = 'GAME_OVER';
    const pub = room.toPublicState();
    expect(pub.murdererReveals.map((item) => item.id).sort()).toEqual([murderer.id, recruit.id].sort());
    expect(pub.murdererReveal?.id).toBe(murderer.id);
  });

  it('stops Murderers from poisoning each other', () => {
    const room = makeRoom(8, 18);
    readyAll(room);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    const recruit = room.players.find((player) => player.role === 'SURVIVOR')!;
    murderer.lives = 4;
    room.recruit(murderer.id, recruit.id);
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(recruit.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    expect(() => room.submitPoison(murderer.id, recruit.id)).toThrow(/Murderers cannot poison|not on your hex/);
  });
});
