import { describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { finishMinigamesWithScores, finishSummary, makeRoom, playPeacefulRound, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function holdShield(room: ReturnType<typeof makeRoom>, playerId: string) {
  const player = room.playerById(playerId)!;
  player.resources = { wood: 6, food: 6, iron: 6 };
  player.shields = 0;
  player.shieldArmed = false;
  player.pendingShield = false;
  player.inventory.shield = 0;
  room.craft(player.id, 'shield');
  return player;
}

function startWordleDuel(seedStart = 7100) {
  for (let seed = seedStart; seed < seedStart + 260; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'wordle');
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.miniGames[0]?.kind === 'wordle') return room;
  }
  throw new Error('Could not roll a wordle duel');
}

describe('shield persistence', () => {
  it('keeps a held shield across rounds, movement, pause, and reconnect until it saves a life', () => {
    const room = makeRoom(3, 31);
    readyAll(room);
    const player = holdShield(room, room.players[0]!.id);
    expect(player.shields).toBe(1);

    for (let round = 0; round < 3; round++) {
      playPeacefulRound(room);
      expect(player.shields).toBe(1);
      expect(player.isAlive).toBe(true);
      expect(room.toPublicState().players.find((entry) => entry.id === player.id)?.shields).toBe(1);
    }

    room.pause();
    expect(player.shields).toBe(1);
    room.resume();
    expect(player.shields).toBe(1);

    const restored = GameRoom.fromSnapshot(room.toSnapshot(), 1);
    const restoredPlayer = restored.playerById(player.id)!;
    expect(restoredPlayer.shields).toBe(1);
    restored.markDisconnected(player.id);
    restored.reconnect(player.token);
    expect(restored.playerById(player.id)?.shields).toBe(1);
    expect(restored.toPublicState().players.find((entry) => entry.id === player.id)?.shields).toBe(1);
  });

  it('uses a shield only once, and only when it blocks a life loss', () => {
    const room = makeRoom(2, 7100);
    readyAll(room);
    const loser = room.players[1]!;
    const winner = room.players[0]!;
    holdShield(room, loser.id);
    loser.lives = 3;
    room.placePlayer(winner.id, 0, 0);
    room.placePlayer(loser.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'wordle');
    room.submitEncounter(winner.id, 'fight');
    room.submitEncounter(loser.id, 'fight');
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    expect(room.miniGames[0]?.kind).toBe('wordle');
    const game = room.miniGames[0]!;
    expect(loser.shields).toBe(1);
    const winnerLives = winner.lives;

    room.submitMinigame(winner.id, { gameId: game.id, wordleGuess: game.wordle!.secret }, game.playStartsAt + 25);
    room.expirePhase((game.wordle!.revealUntil ?? game.playStartsAt) + 1);
    expect(loser.lives).toBe(3);
    expect(loser.shields).toBe(0);
    expect(winner.lives).toBe(winnerLives);
    expect(winner.shields).toBe(0);
    expect(room.syncFor(loser.id, false).private?.lifeNotices.some((notice) => notice.detail === 'Shield blocked: Duel loss')).toBe(true);
    expect(room.lastSummary.some((event) => event.text.includes('protected from Duel loss'))).toBe(true);

    finishSummary(room);
    readyAll(room);
    loser.lives = 3;
    room.placePlayer(winner.id, 0, 0);
    room.placePlayer(loser.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'wordle');
    room.submitEncounter(winner.id, 'fight');
    room.submitEncounter(loser.id, 'fight');
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.miniGames[0]?.kind !== 'wordle') {
      room.expirePhase((room.phaseEndsAt ?? Date.now()) + 1);
    } else {
      const next = room.miniGames[0]!;
      room.submitMinigame(winner.id, { gameId: next.id, wordleGuess: next.wordle!.secret }, next.playStartsAt + 25);
      room.expirePhase((next.wordle!.revealUntil ?? next.playStartsAt) + 1);
    }
    expect(loser.shields).toBe(0);
    expect(loser.lives).toBe(2);
  });

  it('does not spend a shield on poison that cannot take a life', () => {
    const room = makeRoom(4, 7);
    readyAll(room);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    const victim = room.players.find((player) => player.id !== murderer.id)!;
    holdShield(room, victim.id);
    victim.lives = 2;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.submitPoison(murderer.id, victim.id);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    victim.lives = 1;
    playPeacefulRound(room);
    expect(victim.lives).toBe(1);
    expect(victim.shields).toBe(1);
    expect(victim.isAlive).toBe(true);
    expect(room.lastSummary.some((event) => event.text.includes('too weak to finish'))).toBe(true);
  });

  it('shows a mid-game shield as held without letting it change that mini-game', () => {
    const room = startWordleDuel(7400);
    const game = room.miniGames[0]!;
    const loser = room.playerById(game.playerIds[1]!)!;
    const winner = room.playerById(game.playerIds[0]!)!;
    loser.lives = 3;
    loser.resources = { wood: 6, food: 6, iron: 6 };
    room.craft(loser.id, 'shield');
    expect(loser.pendingShield).toBe(true);
    expect(loser.shields).toBe(0);
    expect(room.toPublicState().players.find((entry) => entry.id === loser.id)?.pendingShield).toBe(true);
    expect(room.toPublicState().players.find((entry) => entry.id === loser.id)?.shields).toBe(0);

    room.submitMinigame(winner.id, { gameId: game.id, wordleGuess: game.wordle!.secret }, game.playStartsAt + 25);
    room.expirePhase((game.wordle!.revealUntil ?? game.playStartsAt) + 1);
    expect(loser.lives).toBe(2);
    expect(loser.shields).toBe(1);
    expect(loser.pendingShield).toBe(false);
  });
});
