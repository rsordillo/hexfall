import { describe, expect, it } from 'vitest';
import { makeRoom, readyAll, stayAll, skipSolos, resolveEncountersPeacefully, finishMinigamesWithScores, finishSummary, playPeacefulRound } from './helpers.ts';

function shareHex(room: ReturnType<typeof makeRoom>) {
  readyAll(room);
  const murderer = room.players.find((p) => p.role === 'MURDERER')!;
  const victim = room.players.find((p) => p.id !== murderer.id)!;
  const other = room.players.find((p) => p.id !== murderer.id && p.id !== victim.id)!;
  room.placePlayer(murderer.id, 0, 0);
  room.placePlayer(victim.id, 0, 0);
  room.placePlayer(other.id, 1, 0);
  const extra = room.players.find((p) => p.id !== murderer.id && p.id !== victim.id && p.id !== other.id);
  if (extra) room.placePlayer(extra.id, -1, 0);
  stayAll(room);
  skipSolos(room);
  expect(room.phase).toBe('ENCOUNTER_DECISION');
  return { murderer, victim, other };
}

describe('Murderer poison rules', () => {
  it('rejects poison against a player who is not on the same hex', () => {
    const room = makeRoom(4, 7);
    const { murderer, other } = shareHex(room);
    expect(() => room.submitPoison(murderer.id, other.id)).toThrow(/not on your hex/);
  });

  it('rejects poison against a player with 1 life left', () => {
    const room = makeRoom(4, 7);
    const { murderer, victim } = shareHex(room);
    victim.lives = 1;
    expect(() => room.submitPoison(murderer.id, victim.id)).toThrow(/1 life left/);
    expect(murderer.poisonTargetId).toBeNull();
    expect(murderer.poisonDecided).toBe(false);
  });

  it('does not announce poison in the same round it is chosen', () => {
    const room = makeRoom(4, 7);
    const { murderer, victim } = shareHex(room);
    const livesBefore = victim.lives;
    room.submitPoison(murderer.id, victim.id);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    expect(room.lastSummary.some((event) => event.kind === 'murder')).toBe(false);
    expect(room.syncFor(victim.id, false).private?.lifeNotices.some((notice) => notice.cause === 'Poisoned')).toBe(false);
    expect(victim.lives).toBeGreaterThanOrEqual(livesBefore - 1);
    expect(room.lastSummary.some((event) => event.text.includes('was murdered'))).toBe(false);
    expect(JSON.stringify(room.toPublicState())).not.toContain('poisonLockedTarget');
  });

  it('never lets delayed poison eliminate a player who is down to 1 life', () => {
    const room = makeRoom(4, 7);
    const { murderer, victim } = shareHex(room);
    victim.lives = 2;
    room.submitPoison(murderer.id, victim.id);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    victim.lives = 1;
    playPeacefulRound(room);
    expect(victim.lives).toBe(1);
    expect(victim.isAlive).toBe(true);
    expect(room.lastSummary.some((event) => event.text.includes('too weak to finish'))).toBe(true);
    expect(room.lastSummary.some((event) => event.kind === 'murder')).toBe(false);
  });

  it('sends poison lock state only to the Murderer', () => {
    const room = makeRoom(4, 7);
    const { murderer, victim, other } = shareHex(room);
    const murdererPriv = room.syncFor(murderer.id, false).private!;
    const survivorPriv = room.syncFor(victim.id, false).private!;
    expect(murdererPriv.poisonCooldownUntilRound).toBe(1);
    expect(murdererPriv.prompt.poisonTargets?.some((target) => target.id === victim.id)).toBe(true);
    expect(survivorPriv.poisonCooldownUntilRound).toBeUndefined();
    expect(survivorPriv.poisonLockedTarget).toBeUndefined();
    expect(survivorPriv.prompt.poisonTargets).toBeUndefined();
    expect(JSON.stringify(survivorPriv)).not.toContain('poisonLockedTarget');
    expect(JSON.stringify(room.syncFor(other.id, false).private)).not.toContain('poisonCooldownUntilRound');

    victim.lives = 1;
    const targets = room.syncFor(murderer.id, false).private?.prompt.poisonTargets ?? [];
    expect(targets.find((target) => target.id === victim.id)?.protected).toBe(true);

    victim.lives = 3;
    room.submitPoison(murderer.id, victim.id);
    expect(room.syncFor(murderer.id, false).private?.poisonLockedTarget).toEqual({ id: victim.id, name: victim.name });
    expect(room.syncFor(victim.id, false).private?.poisonLockedTarget).toBeUndefined();
  });
});
