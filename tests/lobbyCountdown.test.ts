import { describe, expect, it } from 'vitest';
import { formatMmSs, LOBBY_ADD_TIME_MS, LOBBY_COUNTDOWN_MS } from '../shared/gameRules.ts';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import type { Avatar } from '../shared/types.ts';

const emoji = (value: string): Avatar => ({ type: 'emoji', value });

function lobbyRoom(now = 10_000): GameRoom {
  return new GameRoom({ roomCode: 'LOBB', seed: 7, timerScale: 1, presentationPacing: false, now });
}

function addReadyPlayer(room: GameRoom, name: string, face: string, now: number, ready = false) {
  const player = room.addPlayer(name, emoji(face), '19-35', now);
  room.completeOnboarding(player.id, now);
  if (ready) room.markReady(player.id, now);
  return player;
}

describe('lobby countdown', () => {
  it('starts a 2-minute lobby countdown when the room is created', () => {
    const now = 10_000;
    const room = lobbyRoom(now);
    expect(LOBBY_COUNTDOWN_MS).toBe(120_000);
    expect(room.phase).toBe('LOBBY');
    expect(room.phaseStartedAt).toBe(now);
    expect(room.phaseEndsAt).toBe(now + 120_000);
    expect(room.toPublicState(now).phaseEndsAt).toBe(now + 120_000);
    expect(formatMmSs(120_000)).toBe('2:00');
    expect(formatMmSs(119_000)).toBe('1:59');
    expect(formatMmSs(0)).toBe('0:00');
  });

  it('lets the host add one minute to the lobby deadline', () => {
    const now = 10_000;
    const room = lobbyRoom(now);
    const originalEnd = room.phaseEndsAt!;
    room.addLobbyTime(now + 5_000);
    expect(LOBBY_ADD_TIME_MS).toBe(60_000);
    expect(room.phaseEndsAt).toBe(originalEnd + 60_000);
    expect(room.phase).toBe('LOBBY');
  });

  it('lets the host start early and clears the lobby countdown', () => {
    const now = 10_000;
    const room = lobbyRoom(now);
    addReadyPlayer(room, 'Alex', '🦊', now);
    addReadyPlayer(room, 'Blair', '🐻', now);
    expect(room.players.every((p) => !p.ready)).toBe(true);
    room.startGame(now + 15_000);
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.phaseEndsAt).not.toBe(now + 120_000);
    expect(room.lobbyCountdownExpired).toBe(false);
  });

  it('auto-readies unready players and starts when the lobby countdown expires', () => {
    const now = 10_000;
    const waiting = lobbyRoom(now);
    const alexWaiting = waiting.addPlayer('Alex', emoji('🦊'), '19-35', now);
    const blairWaiting = waiting.addPlayer('Blair', emoji('🐻'), '19-35', now);
    waiting.markReady(alexWaiting.id, now);
    expect(blairWaiting.ready).toBe(false);
    waiting.tick(now + 120_000);
    expect(alexWaiting.ready).toBe(true);
    expect(blairWaiting.ready).toBe(true);
    expect(waiting.phase).toBe('LOBBY');

    const room = lobbyRoom(now);
    addReadyPlayer(room, 'Alex', '🦊', now, true);
    const blair = addReadyPlayer(room, 'Blair', '🐻', now, false);
    expect(blair.ready).toBe(false);
    room.tick(now + 120_000);
    expect(room.phase).toBe('ROLE_REVEAL');
  });

  it('keeps the lobby open and marks players ready when the timer expires before two players join', () => {
    const now = 10_000;
    const room = lobbyRoom(now);
    const alex = addReadyPlayer(room, 'Alex', '🦊', now, false);
    room.tick(now + 120_000);
    expect(room.phase).toBe('LOBBY');
    expect(alex.ready).toBe(true);
    expect(room.toPublicState(now + 120_000).lobbyWaitingForPlayers).toBe(true);
    expect(() => room.tick(now + 120_200)).not.toThrow();
  });

  it('starts immediately when every lobby player is ready before the countdown ends', () => {
    const now = 10_000;
    const room = lobbyRoom(now);
    addReadyPlayer(room, 'Alex', '🦊', now, true);
    addReadyPlayer(room, 'Blair', '🐻', now, true);
    expect(room.phase).toBe('ROLE_REVEAL');
  });
});
