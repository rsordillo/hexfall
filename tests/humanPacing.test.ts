import { describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { BRAWL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { castPresentationMs } from '../shared/presentation.ts';

function makeMatch(names = ['Alex', 'Blair', 'Casey'], timerScale = 1) {
  const room = new GameRoom({ roomCode: 'PACE', seed: 33, timerScale });
  for (const name of names) {
    const player = room.addPlayer(name, { type: 'emoji', value: '🦊' }, '19-35');
    room.completeOnboarding(player.id);
  }
  room.startGame(1000);
  return room;
}

function startCentreContest(botOnly = false) {
  const room = botOnly ? makeMatch(['Alex', 'Blair', 'Casey', 'Spectator']) : makeMatch();
  if (botOnly) {
    for (const player of room.players) {
      if (player.name === 'Spectator') player.isAlive = false;
      else player.isBot = true;
    }
  }
  for (const tile of room.map) tile.collapsed = tile.q !== 0 || tile.r !== 0;
  room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((kind) => kind !== 'precision');
  room.expirePhase(8000);
  const [game] = room.miniGames;
  expect(game?.kind).toBe('precision');
  for (const player of room.players.filter((p) => p.isAlive)) {
    room.tapToStart(player.id, game!.id, 8100);
  }
  return { room, game: game! };
}

describe('human pacing', () => {
  it('lets the host intro finish even if all phones ready immediately', () => {
    const room = makeMatch();
    for (const player of room.players) room.markReady(player.id, 1100);
    expect(room.phase).toBe('ROLE_REVEAL');
    const introEnds = 1000 + castPresentationMs(3) + 200;
    expect(room.tick(introEnds - 1)).toBe(false);
    expect(room.tick(introEnds)).toBe(true);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('keeps the revealed map visible before an encounter', () => {
    const room = makeMatch();
    room.expirePhase(8000);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    for (const player of room.players) room.submitMove(player.id, { q: 0, r: 0 }, 8100);
    expect(room.phase).toBe('REVEAL_AND_BOX');
    room.tick(8200);
    expect(room.phase).toBe('REVEAL_AND_BOX');
    room.tick(9900);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
  });

  it('holds a fast human contest and delivers a post-lock reveal without taking more inputs', () => {
    const { room, game } = startCentreContest();
    const playAt = game.playStartsAt + 10;
    for (const player of room.players) {
      room.submitMinigame(player.id, { gameId: game.id, precisionPos: 0.5 }, playAt);
    }
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    room.tick(playAt + 1200);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    room.tick(playAt + 2500);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
  });

  it('allows bot-only games to finish immediately even with a human spectator', () => {
    const { room, game } = startCentreContest(true);
    const playAt = game.playStartsAt + 10;
    for (const id of game.playerIds) {
      room.submitMinigame(id, { gameId: game.id, precisionPos: 0.5 }, playAt);
    }
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
  });

  it('honors a late human submission and keeps the reveal past the original deadline', () => {
    const { room, game } = startCentreContest();
    const deadline = room.phaseEndsAt!;
    for (const player of room.players) {
      room.submitMinigame(player.id, { gameId: game.id, precisionPos: 0.5 }, deadline - 1);
    }
    room.tick(deadline);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    room.tick(deadline + 1199);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
  });

  it('locks out a no-show at the deadline without cutting off a human reveal', () => {
    const { room, game } = startCentreContest();
    const [alex, blair] = room.players;
    const deadline = room.phaseEndsAt!;
    room.submitMinigame(alex!.id, { gameId: game.id, precisionPos: 0.5 }, deadline - 1);
    expect(() => room.submitMinigame(blair!.id, { gameId: game.id, precisionPos: 0.4 }, deadline + 1)).toThrow('Time is up');
    room.tick(deadline);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    room.expirePhase(deadline + 2);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
  });

  it('does not claim an answer was received when a disconnect timeout assigns a score', () => {
    const { room } = startCentreContest();
    const alex = room.players[0]!;
    room.markDisconnected(alex.id, 8_200);
    room.tick(8_200 + 10_000);
    const priv = room.toPrivateState(alex.id)!;
    expect(priv.submittedMiniGame).toBe(true);
    expect(priv.miniGameAnswerReceived).toBe(false);
  });

  it.each([true, false])('auto-advances a no-contest elimination (human playing: %s)', (humanPlaying) => {
    const room = makeMatch(['Alex', 'Blair', 'Casey', 'Spectator'], 0.25);
    for (const [index, player] of room.players.entries()) {
      player.isBot = index !== 3 && (!humanPlaying || index !== 1);
      if (index === 3) player.isAlive = false;
      room.placePlayer(player.id, index - 1, 0);
    }
    while (room.phase !== 'MINIGAMES_AND_BOXES') room.expirePhase(8000);
    const victim = room.players[0]!;
    victim.lives = 1;
    const falling = room.map.find((hex) => hex.q === victim.q && hex.r === victim.r);
    if (falling) falling.cracking = true;
    if (room.miniGames.length > 0) {
      for (const game of room.miniGames) {
        for (const id of game.playerIds) {
          game.submitted[id] = true;
          game.results[id] = game.mode === 'solo' ? 1000 : 800;
          if (game.kind === 'memory') game.memoryCorrect[id] = (game.memorySequences[id] ?? game.memorySequence).length;
        }
      }
    }
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(8000);
    expect(victim.isAlive).toBe(false);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
  });
});
