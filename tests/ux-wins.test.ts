import { describe, expect, it } from 'vitest';
import { GAME_TITLES, craftDisabledReason } from '../shared/gameRules.ts';
import { lobbyPlayerBadge, lobbyStartBlockReason } from '../shared/lobbyStatus.ts';
import { DISCONNECT_GRACE_MS, GameRoom } from '../server/src/game/stateMachine.ts';
import { hostCenterStage, liveHostFights } from '../web/src/host/hostStage.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';

function lobbyRoom() {
  return new GameRoom({ roomCode: 'UXWN', seed: 11, timerScale: 1, presentationPacing: false });
}

function startTicTacToeDuel(seedStart = 700) {
  for (let seed = seedStart; seed < seedStart + 160; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    const game = room.miniGames[0];
    if (game?.kind === 'tic_tac_toe') {
      for (const id of game.playerIds) room.tapToStart(id, game.id, game.startedAt + 10);
      room.tick(game.startedAt + 20);
      return room;
    }
  }
  throw new Error('Could not roll a Tic-Tac-Toe duel');
}

describe('lobby start blockers', () => {
  it('shows Reading guide and names who is holding up Start', () => {
    const room = lobbyRoom();
    const alex = room.addPlayer('Alex', { type: 'emoji', value: '🦊' }, '19-35');
    const blair = room.addPlayer('Blair', { type: 'emoji', value: '🐻' }, '19-35');
    room.completeOnboarding(alex.id);
    const pub = room.toPublicState();
    expect(lobbyPlayerBadge(pub.players.find((player) => player.id === blair.id)!)).toBe('Reading guide');
    expect(lobbyStartBlockReason(pub.players, pub.minPlayers)).toBe('Blair is still reading the guide');
    expect(room.canStartLobby()).toBe(false);
  });

  it('shows Away and blocks start while a human is disconnected', () => {
    const room = lobbyRoom();
    const alex = room.addPlayer('Alex', { type: 'emoji', value: '🦊' }, '19-35');
    const blair = room.addPlayer('Blair', { type: 'emoji', value: '🐻' }, '19-35');
    room.completeOnboarding(alex.id);
    room.completeOnboarding(blair.id);
    room.markDisconnected(blair.id, 2_000);
    const pub = room.toPublicState();
    expect(lobbyPlayerBadge(pub.players.find((player) => player.id === blair.id)!)).toBe('Away');
    expect(lobbyStartBlockReason(pub.players, pub.minPlayers)).toBe('Blair is away');
    expect(room.canStartLobby()).toBe(false);
  });

  it('allows start once every human finished the guide and is connected', () => {
    const room = lobbyRoom();
    const alex = room.addPlayer('Alex', { type: 'emoji', value: '🦊' }, '19-35');
    const blair = room.addPlayer('Blair', { type: 'emoji', value: '🐻' }, '19-35');
    room.completeOnboarding(alex.id);
    room.completeOnboarding(blair.id);
    expect(lobbyStartBlockReason(room.toPublicState().players, 2)).toBeNull();
    expect(room.canStartLobby()).toBe(true);
  });
});

describe('disconnect auto-resolve', () => {
  it('auto-readies a disconnected living player after the grace period', () => {
    const room = makeRoom(2, 21);
    const alex = room.players[0]!;
    room.markReady(room.players[1]!.id, 2_000);
    room.markDisconnected(alex.id, 2_100);
    room.tick(2_100 + DISCONNECT_GRACE_MS - 1);
    expect(alex.ready).toBe(false);
    expect(room.phase).toBe('ROLE_REVEAL');
    room.tick(2_100 + DISCONNECT_GRACE_MS);
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.allReadyCountdown).toBe(true);
    room.tick((room.phaseEndsAt ?? 0) + 1);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('auto-locks a disconnected mover after grace and lets the round continue', () => {
    const room = makeRoom(2, 22);
    readyAll(room);
    expect(room.phase).toBe('MOVEMENT');
    const alex = room.players[0]!;
    const blair = room.players[1]!;
    room.submitMove(blair.id, { q: blair.q, r: blair.r }, 3_000);
    room.markDisconnected(alex.id, 3_100);
    room.tick(3_100 + DISCONNECT_GRACE_MS - 1);
    expect(alex.pendingMove).toBeNull();
    room.tick(3_100 + DISCONNECT_GRACE_MS);
    expect(room.phase).not.toBe('MOVEMENT');
    expect(alex.isAlive).toBe(true);
  });

  it('moves a disconnected player off a cracking hex when a safe neighbour exists', () => {
    const room = makeRoom(2, 23);
    readyAll(room);
    const alex = room.players[0]!;
    const here = room.map.find((hex) => hex.q === alex.q && hex.r === alex.r)!;
    here.cracking = true;
    room.markDisconnected(alex.id, 3_000);
    room.tick(3_000 + DISCONNECT_GRACE_MS);
    expect(alex.pendingMove).not.toEqual({ q: alex.q, r: alex.r });
    const dest = room.map.find((hex) => hex.q === alex.pendingMove!.q && hex.r === alex.pendingMove!.r);
    expect(dest?.cracking).toBeFalsy();
  });

  it('lets a reconnecting player act if they return before grace expires', () => {
    const room = makeRoom(2, 24);
    readyAll(room);
    const alex = room.players[0]!;
    room.markDisconnected(alex.id, 3_000);
    room.reconnect(alex.token);
    room.tick(3_000 + DISCONNECT_GRACE_MS + 50);
    expect(alex.connected).toBe(true);
    expect(alex.pendingMove).toBeNull();
    room.submitMove(alex.id, { q: alex.q, r: alex.r }, 14_000);
    expect(alex.pendingMove).toEqual({ q: alex.q, r: alex.r });
  });

  it('auto-skips a disconnected solo duel request after grace', () => {
    const room = makeRoom(2, 25);
    readyAll(room);
    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    const alex = room.players[0]!;
    room.markDisconnected(alex.id, 5_000);
    room.tick(5_000 + DISCONNECT_GRACE_MS);
    expect(alex.duelSkipped).toBe(true);
  });

  it('auto-plays Tic-Tac-Toe for a disconnected fighter after grace', () => {
    const room = startTicTacToeDuel();
    const game = room.miniGames[0]!;
    expect(game.playStarted).toBe(true);
    const turnId = game.ticTacToe!.turnPlayerId!;
    const waitingId = game.playerIds.find((id) => id !== turnId)!;
    const droppedAt = game.playStartsAt + 200;
    room.markDisconnected(turnId, droppedAt);
    room.tick(droppedAt + DISCONNECT_GRACE_MS - 1);
    expect(game.ticTacToe!.board.every((cell) => cell == null)).toBe(true);
    room.tick(droppedAt + DISCONNECT_GRACE_MS);
    expect(game.ticTacToe!.board.some((cell) => cell != null)).toBe(true);
    expect(game.submitted[turnId] || game.ticTacToe!.turnPlayerId === waitingId || game.ticTacToe!.winnerId || game.ticTacToe!.draw).toBe(true);
  });
});

describe('TV minigame titles and progress', () => {
  it('publishes a live progress string and a titled fight stage once play starts', () => {
    const room = makeRoom(2, 42);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    const game = room.miniGames[0]!;
    for (const id of game.playerIds) room.tapToStart(id, game.id, game.startedAt + 5);
    room.tick(game.startedAt + 10);
    const pub = room.toPublicState(game.playStartsAt + 10);
    expect(GAME_TITLES[pub.miniGames[0]!.kind]).toBeTruthy();
    expect(pub.miniGames[0]!.progress).toBeTruthy();
    expect(['Memory Flash', 'Precision Stop', 'Reaction', 'Quick Math Sprint', 'Estimate', 'Trivia']).toContain(
      GAME_TITLES[pub.miniGames.find((entry) => ['memory', 'precision', 'reaction', 'math', 'estimate', 'trivia'].includes(entry.kind))?.kind ?? pub.miniGames[0]!.kind],
    );
    if (pub.miniGames.every((entry) => entry.playStarted && entry.kind !== 'blind')) {
      expect(hostCenterStage(pub)).toBe('fights');
      expect(liveHostFights(pub).length).toBeGreaterThan(0);
    }
  });

  it('keeps Memory Flash, Precision Stop, Reaction, Math, and Estimate titles available for the TV', () => {
    expect(GAME_TITLES.memory).toBe('Memory Flash');
    expect(GAME_TITLES.precision).toBe('Precision Stop');
    expect(GAME_TITLES.reaction).toBe('Reaction');
    expect(GAME_TITLES.math).toBe('Quick Math Sprint');
    expect(GAME_TITLES.estimate).toBe('Estimate');
  });
});

describe('craft disabled reasons', () => {
  it('explains missing resources, an existing shield, and max lives', () => {
    expect(craftDisabledReason('shield', {
      resources: { wood: 1, food: 0, iron: 0 },
      shields: 0,
      lives: 3,
      maxLives: 4,
    })).toBe('Need 1 Wood, 1 Food and 1 Iron');
    expect(craftDisabledReason('shield', {
      resources: { wood: 2, food: 1, iron: 1 },
      shields: 1,
      lives: 3,
      maxLives: 4,
    })).toBe('Already shielded');
    expect(craftDisabledReason('extraLife', {
      resources: { wood: 1, food: 2, iron: 1 },
      shields: 0,
      lives: 4,
      maxLives: 4,
    })).toBe('Max lives');
    expect(craftDisabledReason('doubleMove', {
      resources: { wood: 0, food: 1, iron: 1 },
      shields: 0,
      lives: 3,
      maxLives: 4,
    })).toBe('Need 1 Wood');
  });
});
