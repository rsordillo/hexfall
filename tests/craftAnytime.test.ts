import { describe, expect, it } from 'vitest';
import { ALL_READY_COUNTDOWN_MS } from '../shared/gameRules.ts';
import { DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function giveCraftStock(room: ReturnType<typeof makeRoom>, lives = 2) {
  for (const player of room.players) {
    player.lives = lives;
    player.resources = { wood: 6, food: 6, iron: 6 };
  }
}

function startWordleDuel(seedStart = 6100) {
  for (let seed = seedStart; seed < seedStart + 260; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    giveCraftStock(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'wordle');
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    const murderer = room.players.find((player) => player.role === 'MURDERER' && player.isAlive);
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.miniGames[0]?.kind === 'wordle') return room;
  }
  throw new Error('Could not roll a wordle duel');
}

describe('craft anytime', () => {
  it('lets a living player craft Shield and Extra Life in each live phase', () => {
    const room = makeRoom(3, 77);
    readyAll(room);
    giveCraftStock(room, 2);

    const phases: string[] = [];
    const craftOnce = () => {
      const player = room.players[0]!;
      player.shields = 0;
      player.shieldArmed = false;
      player.pendingShield = false;
      player.inventory.shield = 0;
      player.lives = 2;
      player.pendingExtraLives = 0;
      player.resources = { wood: 6, food: 6, iron: 6 };
      room.craft(player.id, 'shield');
      room.craft(player.id, 'medkit');
      phases.push(room.phase);
    };

    expect(room.phase).toBe('MOVEMENT');
    craftOnce();
    expect(room.players[0]!.shields).toBe(1);
    expect(room.players[0]!.lives).toBe(3);

    stayAll(room);
    expect(room.phase).toBe('REVEAL_AND_BOX');
    craftOnce();

    skipSolos(room);
    resolveEncountersPeacefully(room);
    if (room.phase === 'ENCOUNTER_DECISION') {
      craftOnce();
      room.expirePhase();
    }
    if (room.phase === 'MINIGAMES_AND_BOXES') {
      const participant = room.miniGames[0]?.playerIds[0];
      const waiter = room.players.find((player) => player.isAlive && player.id !== participant) ?? room.players[0]!;
      waiter.resources = { wood: 6, food: 6, iron: 6 };
      waiter.lives = 2;
      waiter.shields = 0;
      waiter.shieldArmed = false;
      waiter.pendingShield = false;
      room.craft(waiter.id, 'shield');
      expect(waiter.shields).toBe(1);
      phases.push('MINIGAMES_WAIT');
      room.expirePhase(room.phaseEndsAt ?? Date.now());
    }
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    craftOnce();
    room.continueRound(room.round);
    if (room.phase === 'NEXT_ROUND_READY') {
      craftOnce();
    }
    expect(phases).toEqual(expect.arrayContaining(['MOVEMENT', 'REVEAL_AND_BOX', 'ROUND_SUMMARY_AND_COLLAPSE']));
  });

  it('keeps Double Move and Cloak on Movement only', () => {
    const room = makeRoom(2, 88);
    readyAll(room);
    giveCraftStock(room);
    stayAll(room);
    expect(room.phase).toBe('REVEAL_AND_BOX');
    expect(() => room.craft(room.players[0]!.id, 'cloak')).toThrow(/Movement/);
    expect(() => room.usePower(room.players[0]!.id, 'doubleMove')).toThrow(/Movement/);
  });

  it('rejects crafts while paused, after elimination, and outside a live match', () => {
    const lobby = makeRoom(2, 91);
    lobby.phase = 'LOBBY';
    lobby.players[0]!.resources = { wood: 6, food: 6, iron: 6 };
    expect(() => lobby.craft(lobby.players[0]!.id, 'shield')).toThrow(/match/i);

    const room = makeRoom(2, 92);
    readyAll(room);
    giveCraftStock(room);
    room.pause();
    expect(() => room.craft(room.players[0]!.id, 'shield')).toThrow(/paused/i);
    room.resume();
    room.craft(room.players[0]!.id, 'shield');
    expect(room.players[0]!.shields).toBe(1);

    const out = room.players[1]!;
    out.isAlive = false;
    out.lives = 0;
    out.resources = { wood: 6, food: 6, iron: 6 };
    expect(() => room.craft(out.id, 'medkit')).toThrow(/not active/);
    expect(out.isAlive).toBe(false);
    expect(out.lives).toBe(0);
  });

  it('does not reset the 5 second ready start when someone crafts', () => {
    const room = makeRoom(2, 93);
    readyAll(room);
    giveCraftStock(room);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(room.phaseEndsAt ?? Date.now());
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') room.continueRound(room.round);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    room.markReady(room.players[0]!.id, 20_000);
    room.markReady(room.players[1]!.id, 20_000);
    expect(room.allReadyCountdown).toBe(true);
    const endsAt = room.phaseEndsAt;
    room.players[0]!.shields = 0;
    room.players[0]!.shieldArmed = false;
    room.players[0]!.resources = { wood: 6, food: 6, iron: 6 };
    room.craft(room.players[0]!.id, 'shield');
    expect(room.phaseEndsAt).toBe(endsAt);
    expect(room.allReadyCountdown).toBe(true);
    expect((room.phaseEndsAt ?? 0) - 20_000).toBeLessThanOrEqual(ALL_READY_COUNTDOWN_MS);
  });

  it('applies simultaneous crafts once and rejects a second Shield', () => {
    const room = makeRoom(2, 94);
    readyAll(room);
    giveCraftStock(room, 2);
    const [a, b] = room.players;
    room.craft(a!.id, 'shield');
    room.craft(b!.id, 'medkit');
    expect(a!.shields).toBe(1);
    expect(b!.lives).toBe(3);
    expect(() => room.craft(a!.id, 'shield')).toThrow(/Already shielded/);
    expect(a!.resources).toEqual({ wood: 4, food: 5, iron: 5 });
  });

  it('holds a mid-game Shield and Extra Life until that mini-game result is applied', () => {
    const room = startWordleDuel();
    const game = room.miniGames[0]!;
    const [loserId, winnerId] = [game.playerIds[1]!, game.playerIds[0]!];
    const loser = room.playerById(loserId)!;
    const winner = room.playerById(winnerId)!;
    loser.lives = 1;
    loser.shields = 0;
    loser.shieldArmed = false;
    loser.resources = { wood: 6, food: 6, iron: 6 };
    winner.resources = { wood: 6, food: 6, iron: 6 };

    room.craft(loser.id, 'shield');
    room.craft(loser.id, 'medkit');
    expect(loser.pendingShield).toBe(true);
    expect(loser.pendingExtraLives).toBe(1);
    expect(loser.shields).toBe(0);
    expect(loser.lives).toBe(1);
    expect(room.toPrivateState(loser.id)?.craftCountsFromNextGame).toBe(true);

    room.submitMinigame(winner.id, { gameId: game.id, wordleGuess: game.wordle!.secret }, game.playStartsAt + 25);
    expect(game.wordle!.revealed).toBe(true);
    room.expirePhase((game.wordle!.revealUntil ?? game.playStartsAt) + 1);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    expect(loser.isAlive).toBe(false);
    expect(loser.lives).toBe(0);
    expect(loser.pendingShield).toBe(false);
    expect(loser.pendingExtraLives).toBe(0);
    expect(() => room.craft(loser.id, 'medkit')).toThrow(/not active/);
  });

  it('lets a waiting player craft immediately during someone else\'s duel', () => {
    const room = makeRoom(3, 6400);
    readyAll(room);
    giveCraftStock(room, 2);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    const waiter = room.players[2]!;
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames.some((game) => game.playerIds.includes(waiter.id))).toBe(false);
    waiter.shields = 0;
    waiter.shieldArmed = false;
    waiter.lives = 2;
    room.craft(waiter.id, 'shield');
    room.craft(waiter.id, 'medkit');
    expect(waiter.shields).toBe(1);
    expect(waiter.lives).toBe(3);
    expect(waiter.pendingShield).toBe(false);
  });
});
