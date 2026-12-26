import { describe, expect, it } from 'vitest';
import { sequenceRng } from '../server/src/game/rng.ts';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { normalizeMysteryChoice } from '../server/src/game/mysteryBox.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function offerCentreBox(seed = 31) {
  const room = makeRoom(3, seed);
  readyAll(room);
  const solo = room.players[0]!;
  const waiter = room.players[1]!;
  room.placePlayer(solo.id, 0, 0);
  room.placePlayer(waiter.id, 1, 0);
  room.placePlayer(room.players[2]!.id, -1, 0);
  stayAll(room);
  waiter.mysteryOffered = true;
  expect(room.phase).toBe('REVEAL_AND_BOX');
  expect(solo.mysteryOffered).toBe(true);
  expect(waiter.mysteryOffered).toBe(true);
  return { room, solo, waiter };
}

function resourceTotal(player: { resources: { wood: number; food: number; iron: number } }): number {
  return player.resources.wood + player.resources.food + player.resources.iron;
}

describe('mystery box flip and skip', () => {
  it('normalizes Flip and the legacy Open choice', () => {
    expect(normalizeMysteryChoice('flip')).toBe('flip');
    expect(normalizeMysteryChoice('open')).toBe('flip');
    expect(normalizeMysteryChoice('skip')).toBe('skip');
    expect(normalizeMysteryChoice('nope')).toBeNull();
  });

  it('flips for a resource reward and reports it in the feed', () => {
    const { room, solo } = offerCentreBox(31);
    const before = resourceTotal(solo);
    room.rng = sequenceRng([0.1, 0.2, 0.3]);
    room.submitMystery(solo.id, 'flip');
    expect(solo.mysteryChoice).toBe('flip');
    expect(solo.mysteryOutcome).toBe('resources');
    expect(room.syncFor(solo.id, false).private?.mysteryOutcome).toBe('resources');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(resourceTotal(solo)).toBe(before + 2);
    expect(solo.lives).toBe(3);
    expect(solo.edge).toBe(0);
    expect(room.lastSummary.some((event) => event.text === `${solo.name} flipped the Mystery Box and found supplies.`)).toBe(true);
  });

  it('flips into a solo challenge and still accepts the legacy Open choice', () => {
    const { room, solo } = offerCentreBox(31);
    room.rng = sequenceRng([0.9, 0.1, 0.2, 0.3, 0.4]);
    room.submitMystery(solo.id, 'open');
    expect(solo.mysteryChoice).toBe('flip');
    expect(solo.mysteryOutcome).toBe('challenge');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames.some((game) => game.mode === 'solo' && game.playerIds.includes(solo.id))).toBe(true);
  });

  it('skips safely, reports the skip, and resolves without waiting for timeout', () => {
    const { room, solo } = offerCentreBox(31);
    const before = resourceTotal(solo);
    room.submitMystery(solo.id, 'skip');
    expect(solo.mysteryChoice).toBe('skip');
    expect(solo.mysteryOutcome).toBe('skip');
    skipSolos(room);
    expect(room.phase).not.toBe('REVEAL_AND_BOX');
    resolveEncountersPeacefully(room);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(resourceTotal(solo)).toBe(before);
    expect(solo.lives).toBe(3);
    expect(solo.edge).toBe(0);
    expect(room.miniGames.some((game) => game.mode === 'solo' && game.playerIds.includes(solo.id))).toBe(false);
    expect(room.lastSummary.some((event) => event.text === `${solo.name} skipped the Mystery Box.`)).toBe(true);
    solo.isAlive = false;
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') room.continueRound(room.round);
    if (room.phase === 'NEXT_ROUND_READY') {
      for (const player of room.living()) room.markReady(player.id);
      if (room.phase === 'NEXT_ROUND_READY') room.expirePhase(60_000);
    }
    expect(solo.mysteryOutcome).toBeNull();
    expect(room.players.every((player) => player.mysteryOutcome == null)).toBe(true);
  });

  it('keeps the first Flip or Skip choice and treats retries as harmless', () => {
    const { room, solo } = offerCentreBox(31);
    room.rng = sequenceRng([0.2, 0.3, 0.4]);
    room.submitMystery(solo.id, 'flip');
    room.submitMystery(solo.id, 'skip');
    expect(solo.mysteryChoice).toBe('flip');
    expect(solo.mysteryOutcome).toBe('resources');
  });

  it('defaults an unanswered box to Skip on timeout', () => {
    const { room, solo } = offerCentreBox(31);
    room.expirePhase(20_000);
    expect(solo.mysteryOutcome).toBe('skip');
    expect(room.phase).not.toBe('REVEAL_AND_BOX');
  });

  it('lets a bot Flip or Skip and keeps a reconnect snapshot of the landed coin', () => {
    const { room, solo } = offerCentreBox(31);
    solo.isBot = true;
    room.rng = sequenceRng([0.1, 0.2]);
    expect(room.actBots()).toBe(true);
    expect(solo.mysteryChoice === 'flip' || solo.mysteryChoice === 'skip').toBe(true);
    const snap = room.toSnapshot();
    const restored = GameRoom.fromSnapshot(snap, 1);
    expect(restored.players[0]?.mysteryChoice).toBe(solo.mysteryChoice);
    expect(restored.players[0]?.mysteryOutcome).toBe(solo.mysteryOutcome);
    const priv = room.syncFor(solo.id, false).private;
    expect(priv?.submittedMystery).toBe(true);
    expect(priv?.mysteryOutcome).toBe(solo.mysteryOutcome);
  });
});
