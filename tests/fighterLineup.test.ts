import { describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { FIGHTER_LINEUP_MS } from '../shared/presentation.ts';
import { contestLineupPending, contestWaiting, hostCenterStage } from '../web/src/host/hostStage.ts';
import { readyAll, skipSolos, stayAll } from './helpers.ts';

function pacedRoom(playerCount: number, seed: number) {
  const room = new GameRoom({ roomCode: 'LINE', seed, timerScale: 1, presentationPacing: true });
  const names = ['Alex', 'Blair', 'Casey', 'Drew', 'Eden', 'Fran', 'Gus', 'Hope', 'Ivan', 'Jade', 'Kira', 'Luke'];
  const faces = ['🦊', '🐻', '🐼', '🦁', '🐸', '🐵', '🦄', '🐲', '🐺', '🐯', '🐨', '🐰'];
  for (let i = 0; i < playerCount; i++) {
    const player = room.addPlayer(names[i]!, { type: 'emoji', value: faces[i]! }, '19-35');
    room.completeOnboarding(player.id);
  }
  room.startGame(1_000);
  return room;
}

function enterMinigames(room: GameRoom, now = 8_000) {
  if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') readyAll(room, now);
  if (room.phase !== 'MOVEMENT') room.expirePhase(now);
  return room;
}

function startPairDuel(room: GameRoom) {
  enterMinigames(room);
  room.placePlayer(room.players[0]!.id, 0, 0);
  room.placePlayer(room.players[1]!.id, 0, 0);
  for (const player of room.players.slice(2)) room.placePlayer(player.id, 1, 0);
  stayAll(room, 8_200);
  skipSolos(room, 8_300);
  if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(8_400);
  expect(room.phase).toBe('MINIGAMES_AND_BOXES');
  return room.miniGames.find((game) => game.mode === '1v1')!;
}

function startHexBrawl(room: GameRoom) {
  enterMinigames(room);
  for (const player of room.players) room.placePlayer(player.id, 0, 0);
  stayAll(room, 8_200);
  skipSolos(room, 8_300);
  if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(8_400);
  expect(room.phase).toBe('MINIGAMES_AND_BOXES');
  return room.miniGames[0]!;
}

describe('pre-fight fighter lineup', () => {
  it('holds a Duel for the lineup beat even if both fighters tap immediately', () => {
    const room = pacedRoom(2, 21);
    const game = startPairDuel(room);
    expect(game.mode).toBe('1v1');
    expect(game.playStarted).toBe(false);
    const startedAt = game.startedAt;
    const waiting = room.toPublicState(startedAt + 100);
    expect(waiting.miniGames[0]?.playStarted).toBe(false);
    expect(waiting.miniGames[0]?.status).toBe('waiting');
    expect(contestWaiting(waiting.miniGames[0]!)).toBe(true);
    expect(contestLineupPending(waiting)).toBe(true);
    expect(hostCenterStage(waiting)).toBe('lineup');
    for (const id of game.playerIds) room.tapToStart(id, game.id, startedAt + 50);
    expect(game.playStarted).toBe(false);
    expect(() => room.submitMinigame(game.playerIds[0]!, { gameId: game.id, precisionPos: 0.5 }, startedAt + 80)).toThrow();
    room.tick(startedAt + FIGHTER_LINEUP_MS - 1);
    expect(game.playStarted).toBe(false);
    room.tick(startedAt + FIGHTER_LINEUP_MS);
    expect(game.playStarted).toBe(true);
    expect(game.playStartsAt).toBe(startedAt + FIGHTER_LINEUP_MS);
    const live = room.toPublicState(startedAt + FIGHTER_LINEUP_MS);
    expect(live.miniGames[0]?.playStarted).toBe(true);
    expect(hostCenterStage(live)).toBe('fights');
  });

  it('shows every Brawl fighter, including a 12-player centre contest', () => {
    const room = pacedRoom(12, 34);
    const game = startHexBrawl(room);
    expect(game.mode).toBe('brawl');
    expect(game.playerIds).toHaveLength(12);
    const pub = room.toPublicState(game.startedAt + 20);
    expect(pub.miniGames[0]?.playerIds).toHaveLength(12);
    expect(pub.miniGames[0]?.playStarted).toBe(false);
    expect(hostCenterStage(pub)).toBe('lineup');
    const names = game.playerIds.map((id) => room.playerById(id)?.name);
    expect(names.every(Boolean)).toBe(true);
    expect(new Set(names).size).toBe(12);
  });

  it('lets bot contests wait through the same lineup window', () => {
    const room = pacedRoom(3, 55);
    for (const player of room.players) player.isBot = true;
    const game = startHexBrawl(room);
    expect(game.playerIds.every((id) => game.ready[id])).toBe(true);
    room.tick(game.startedAt + 200);
    expect(game.playStarted).toBe(false);
    room.actBots(game.startedAt + 200);
    expect(game.submitted[game.playerIds[0]!]).toBeFalsy();
    room.tick(game.startedAt + FIGHTER_LINEUP_MS);
    expect(game.playStarted).toBe(true);
  });

  it('does not delay play when presentation pacing is off', () => {
    const room = new GameRoom({ roomCode: 'FAST', seed: 9, timerScale: 1, presentationPacing: false });
    for (const name of ['Alex', 'Blair']) {
      const player = room.addPlayer(name, { type: 'emoji', value: '🦊' }, '19-35');
      room.completeOnboarding(player.id);
    }
    room.startGame(1_000);
    const game = startPairDuel(room);
    expect(game.playStarted).toBe(true);
    expect(room.toPublicState().miniGames[0]?.status).toBe('running');
  });
});
