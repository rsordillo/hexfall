import { describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { ALL_READY_COUNTDOWN_MS } from '../shared/gameRules.ts';
import { buildWaitContext } from '../shared/waitContext.ts';
import { finishMinigamesWithScores, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function makeLiveRoom(count = 6, seed = 17): GameRoom {
  const room = new GameRoom({ roomCode: 'WAIT', seed, timerScale: 1, presentationPacing: true });
  const names = ['Alex', 'Blair', 'Casey', 'Drew', 'Eden', 'Fran', 'Gus', 'Hope', 'Ivan'];
  for (let i = 0; i < count; i++) {
    const player = room.addPlayer(names[i]!, { type: 'emoji', value: '🦊' }, '19-35');
    room.completeOnboarding(player.id);
  }
  room.setIncludeTrivia(false);
  room.startGame(1_000);
  return room;
}

function readyRequired(room: GameRoom, now: number): void {
  for (const player of room.living()) {
    if (player.connected || player.isBot) room.markReady(player.id, now);
  }
}

function playRound(room: GameRoom, now: number): number {
  if (room.phase === 'ROLE_REVEAL' || room.phase === 'NEXT_ROUND_READY') {
    readyRequired(room, now);
    room.tick(now + ALL_READY_COUNTDOWN_MS);
    now += ALL_READY_COUNTDOWN_MS;
  }
    if (room.phase === 'MOVEMENT') {
      stayAll(room, now + 10);
      now += 10;
    }
  if (room.phase === 'REVEAL_AND_BOX') {
    room.tick((room.phaseEndsAt ?? now) + 1);
    now = room.phaseEndsAt ?? now;
  }
  if (room.phase === 'ENCOUNTER_DECISION') {
    resolveEncountersPeacefully(room, now + 10);
    now += 10;
  }
  if (room.phase === 'MINIGAMES_AND_BOXES') {
    finishMinigamesWithScores(room, {}, now + 10);
    now += 10;
  }
  return now;
}

describe('between-game waits', () => {
  it('drops a long role countdown to 5s as soon as the last required player is ready', () => {
    const room = makeLiveRoom(9, 21);
    expect((room.phaseEndsAt ?? 0) - 1_000).toBeGreaterThan(30_000);
    for (const player of room.players.slice(0, -1)) room.markReady(player.id, 2_000);
    expect(room.allReadyCountdown).toBe(false);
    room.markReady(room.players.at(-1)!.id, 3_000);
    expect(room.allReadyCountdown).toBe(true);
    expect(room.phaseEndsAt).toBe(3_000 + ALL_READY_COUNTDOWN_MS);
    room.tick(3_000 + ALL_READY_COUNTDOWN_MS - 1);
    expect(room.phase).toBe('ROLE_REVEAL');
    room.tick(3_000 + ALL_READY_COUNTDOWN_MS);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('does not let eliminated or disconnected players hold up the 5s start', () => {
    const room = makeLiveRoom(4, 22);
    readyRequired(room, 2_000);
    room.tick(7_000);
    expect(room.phase).toBe('MOVEMENT');
    stayAll(room, 7_100);
    skipSolos(room, 9_000);
    resolveEncountersPeacefully(room, 11_000);
    finishMinigamesWithScores(room, {}, 12_000);
    room.tick(room.phaseEndsAt!);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    room.players[0]!.isAlive = false;
    room.markDisconnected(room.players[1]!.id, room.phaseStartedAt! + 10);
    const readyAt = room.phaseStartedAt! + 20;
    room.markReady(room.players[2]!.id, readyAt);
    room.markReady(room.players[3]!.id, readyAt);
    expect(room.allReadyCountdown).toBe(true);
    expect(room.phaseEndsAt).toBe(readyAt + ALL_READY_COUNTDOWN_MS);
    const wait = buildWaitContext({
      pub: room.toPublicState(readyAt),
      youId: room.players[2]!.id,
      promptType: 'ready',
    });
    expect(wait.status).toContain('Everyone required is ready');
    expect(wait.status).not.toContain('MURDERER');
    room.tick(readyAt + ALL_READY_COUNTDOWN_MS);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('names the connected player the host is waiting for', () => {
    const room = makeLiveRoom(3, 23);
    room.markReady(room.players[0]!.id, 1_500);
    room.markReady(room.players[1]!.id, 1_500);
    const context = buildWaitContext({
      pub: room.toPublicState(1_600),
      youId: room.players[0]!.id,
      promptType: 'role',
    });
    expect(context.status).toContain('Waiting for Casey to tap Ready');
    expect(context.action).toBe('Wait for the named players');
    expect(context.endsAt).toBe(room.phaseEndsAt);
  });

  it('keeps the post-ready wait at 5s or less across 15 mixed rounds', () => {
    const room = makeLiveRoom(6, 31);
    const waits: number[] = [];
    let now = 2_000;
    readyRequired(room, now);
    expect(room.phaseEndsAt! - now).toBeLessThanOrEqual(ALL_READY_COUNTDOWN_MS);
    room.tick(now + ALL_READY_COUNTDOWN_MS);
    waits.push(ALL_READY_COUNTDOWN_MS);
    now += ALL_READY_COUNTDOWN_MS;

    for (let round = 1; round <= 15; round++) {
      if (room.phase === 'GAME_OVER') break;
      for (const player of room.players) {
        if (player.isAlive) player.lives = 9;
      }
      for (const hex of room.map) {
        hex.collapsed = false;
        hex.cracking = false;
      }
      if (round === 3) {
        room.markDisconnected(room.players[3]!.id, now);
        room.reconnect(room.players[3]!.token);
      }
      if (round === 8 && room.players[5]?.isAlive) {
        room.players[5]!.lives = 1;
      }
      if (round === 5) {
        room.pause(now);
        room.resume(now + 8_000);
        now += 8_000;
      }
      now = playRound(room, now + 20);
      for (let step = 0; step < 8 && !['NEXT_ROUND_READY', 'GAME_OVER', 'MOVEMENT'].includes(room.phase); step++) {
        if (room.phase === 'MINIGAMES_AND_BOXES') finishMinigamesWithScores(room, {}, now + 10);
        else room.tick((room.phaseEndsAt ?? now) + 1);
        now = Math.max(now + 10, room.phaseEndsAt ?? now);
      }
      if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
        room.tick((room.phaseEndsAt ?? now) + 1);
        now = Math.max(now, room.phaseEndsAt ?? now);
      }
      if (room.phase === 'MOVEMENT' && room.showdown) continue;
      if (room.phase !== 'NEXT_ROUND_READY') continue;
      const readyAt = now + 30;
      readyRequired(room, readyAt);
      const wait = (room.phaseEndsAt ?? readyAt) - readyAt;
      waits.push(wait);
      expect(wait).toBeLessThanOrEqual(ALL_READY_COUNTDOWN_MS);
      room.tick(readyAt + wait);
      expect(['MOVEMENT', 'GAME_OVER', 'MINIGAMES_AND_BOXES']).toContain(room.phase);
      now = readyAt + wait;
    }

    expect(waits.length).toBeGreaterThanOrEqual(15);
    expect(Math.max(...waits)).toBeLessThanOrEqual(ALL_READY_COUNTDOWN_MS);
  });
});
