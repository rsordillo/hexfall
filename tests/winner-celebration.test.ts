import { describe, expect, it } from 'vitest';
import { onlyOneHexRemains } from '../server/src/game/mapGen.ts';
import { SHOWDOWN_RESULT_MS } from '../server/src/game/stateMachine.ts';
import { hostCenterStage, rivalOutCount } from '../web/src/host/hostStage.ts';
import {
  finishMinigamesWithScores,
  finishSummary,
  makeRoom,
  readyAll,
  skipSolos,
  stayAll,
} from './helpers.ts';

function collapseToLastHex(room: ReturnType<typeof makeRoom>) {
  for (const hex of room.map) hex.collapsed = !(hex.q === 0 && hex.r === 0);
  for (const player of room.living()) room.placePlayer(player.id, 0, 0);
}

function playUntilShowdown(room: ReturnType<typeof makeRoom>) {
  readyAll(room);
  collapseToLastHex(room);
  if (room.phase === 'MOVEMENT') stayAll(room);
  skipSolos(room);
  if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
  if (room.phase === 'MINIGAMES_AND_BOXES') {
    const scores = Object.fromEntries(room.living().map((player, index) => [player.id, 900 - index * 40]));
    finishMinigamesWithScores(room, scores);
  }
  finishSummary(room);
}

function playShowdownToGameOver(room: ReturnType<typeof makeRoom>) {
  for (let i = 0; i < 24 && room.phase !== 'GAME_OVER'; i++) {
    if (room.phase === 'NEXT_ROUND_READY' || room.phase === 'ROLE_REVEAL') readyAll(room);
    if (room.phase === 'MOVEMENT') stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') {
      const murderer = room.players.find((player) => player.role === 'MURDERER' && player.isAlive);
      if (murderer) {
        try { room.skipPoison(murderer.id); } catch { /* optional */ }
      }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    }
    if (room.phase === 'MINIGAMES_AND_BOXES') {
      const living = room.living();
      const scores = Object.fromEntries(living.map((player, index) => [player.id, 980 - index * 70]));
      finishMinigamesWithScores(room, scores, 8_000 + i * 1_000);
    }
    finishSummary(room, 9_000 + i * 1_000);
  }
}

describe('showdown winner celebration', () => {
  it('finishes a Showdown with a winner while the public showdown flag can still be set', () => {
    const room = makeRoom(2, 88);
    playUntilShowdown(room);
    expect(onlyOneHexRemains(room.map)).toBe(true);
    expect(room.showdown).toBe(true);
    expect(hostCenterStage(room.toPublicState())).toBe('showdown');

    playShowdownToGameOver(room);
    expect(room.phase).toBe('GAME_OVER');
    expect(room.winnerId).toBeTruthy();
    expect(room.living()).toHaveLength(1);

    const pub = room.toPublicState();
    expect(pub.phase).toBe('GAME_OVER');
    expect(pub.winnerId).toBe(room.winnerId);
    expect(pub.showdown).toBe(true);
    expect(hostCenterStage(pub)).toBe('winner');
    expect(hostCenterStage(pub)).not.toBe('showdown');
  });

  it('ignores a stale Showdown wash-up continue after the next minigame has already started', () => {
    const room = makeRoom(2, 88);
    playUntilShowdown(room);
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE' && room.phaseEndsAt != null) room.tick(room.phaseEndsAt);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const scores = Object.fromEntries(room.living().map((player, index) => [player.id, 960 - index * 80]));
    finishMinigamesWithScores(room, scores, 12_000);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    const washupRound = room.round;
    room.tick(room.phaseEndsAt!);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const gameId = room.miniGames[0]?.id;
    const lives = room.living().map((player) => player.lives);
    room.continueRound(washupRound);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames[0]?.id).toBe(gameId);
    expect(room.living().map((player) => player.lives)).toEqual(lives);
  });

  it('does not count a fallen champion as a rival out', () => {
    expect(rivalOutCount([
      { id: 'a', isAlive: false },
      { id: 'b', isAlive: false },
    ], 'a')).toBe(1);
  });

  it('sends the host centre stage to the winner view for every match-ending path', () => {
    expect(hostCenterStage({ phase: 'GAME_OVER', showdown: true })).toBe('winner');
    expect(hostCenterStage({ phase: 'GAME_OVER', showdown: false })).toBe('winner');
    expect(hostCenterStage({ phase: 'MINIGAMES_AND_BOXES', showdown: true })).toBe('showdown');
    expect(hostCenterStage({
      phase: 'MINIGAMES_AND_BOXES',
      showdown: true,
      miniGames: [{ mode: '1v1', playStarted: false } as never],
    })).toBe('lineup');
    expect(hostCenterStage({
      phase: 'MINIGAMES_AND_BOXES',
      showdown: false,
      miniGames: [{ kind: 'blind', blindClock: { targetMs: 1, startedAt: 0, explainUntil: 0, goAt: 0, countdownStepMs: 1, endsAt: 1 } } as never],
    })).toBe('blind');
    expect(hostCenterStage({ phase: 'MOVEMENT', showdown: false, miniGames: [] })).toBe('map');
  });

  it('auto-advances Showdown minigames without a host Continue click, then crowns a winner', () => {
    const room = makeRoom(2, 88);
    playUntilShowdown(room);
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      expect(room.phaseEndsAt).not.toBeNull();
      room.tick(room.phaseEndsAt!);
    }
    expect(room.showdown).toBe(true);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.living()).toHaveLength(2);

    const firstGameId = room.miniGames[0]?.id;
    const kinds = new Set<string>();
    if (room.miniGames[0]?.kind) kinds.add(room.miniGames[0].kind);

    const scores = Object.fromEntries(room.living().map((player, index) => [player.id, 960 - index * 80]));
    finishMinigamesWithScores(room, scores, 12_000);
    expect(room.living()).toHaveLength(2);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    expect(room.phaseEndsAt).not.toBeNull();
    expect(room.winnerId).toBeNull();
    expect(room.toPublicState().roundWashup?.contests.length).toBeGreaterThan(0);

    room.tick((room.phaseEndsAt ?? 0) - 1);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    room.tick(room.phaseEndsAt!);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames[0]?.mode).toBe('1v1');
    expect(room.miniGames[0]?.id).not.toBe(firstGameId);
    if (room.miniGames[0]?.kind) kinds.add(room.miniGames[0].kind);

    for (let i = 0; i < 16 && room.phase !== 'GAME_OVER'; i++) {
      expect(room.phase).toBe('MINIGAMES_AND_BOXES');
      if (room.miniGames[0]?.kind) kinds.add(room.miniGames[0].kind);
      const living = room.living();
      const nextScores = Object.fromEntries(living.map((player, index) => [player.id, 940 - index * 90]));
      finishMinigamesWithScores(room, nextScores, 20_000 + i * 2_000);
      if (room.winnerId) break;
      expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
      expect(room.phaseEndsAt).not.toBeNull();
      room.tick(room.phaseEndsAt!);
    }

    expect(room.phase).toBe('GAME_OVER');
    expect(room.winnerId).toBeTruthy();
    expect(room.living()).toHaveLength(1);
    expect(hostCenterStage(room.toPublicState())).toBe('winner');
    expect(SHOWDOWN_RESULT_MS).toBe(4_000);
    expect(kinds.size).toBeGreaterThan(0);
  });

  it('still crowns a Centre Brawl survivor without leaving the host on the map', () => {
    const room = makeRoom(4, 7);
    collapseToLastHex(room);
    for (const player of room.players) {
      player.lives = 1;
      player.shields = 0;
    }
    readyAll(room);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    for (let i = 0; i < 16 && !room.winnerId; i++) {
      if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(room.phaseEndsAt ?? Date.now() + 30_000);
      finishSummary(room, 20_000 + i * 1_000);
      if (room.phase === 'NEXT_ROUND_READY') readyAll(room);
    }
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') finishSummary(room, 40_000);
    expect(room.winnerId).toBeTruthy();
    expect(room.phase).toBe('GAME_OVER');
    expect(hostCenterStage(room.toPublicState())).toBe('winner');
  });
});
