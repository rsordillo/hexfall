import { describe, expect, it } from 'vitest';
import {
  BLIND_COUNTDOWN_MS,
  BLIND_DURATION_MS,
  BLIND_EXPLAIN_MS,
  BLIND_TARGET_MS,
  blindClockPhase,
  blindCountdownValue,
} from '../shared/blindClock.ts';
import { DUEL_MINI_GAME_KINDS, FFA_MINI_GAME_KINDS, SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';

function forceKind(kind: MiniGameKind, mode: 'solo' | 'ffa' | '1v1') {
  for (let seed = 40; seed < 260; seed++) {
    const count = mode === 'solo' ? 3 : mode === 'ffa' ? 3 : 2;
    const room = makeRoom(count, seed);
    readyAll(room);
    if (mode === 'solo') {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 1, 0);
      room.placePlayer(room.players[2]!.id, -1, 0);
      stayAll(room);
      room.recentSoloKinds[room.players[0]!.id] = SOLO_MINI_GAME_KINDS.filter((item) => item !== kind);
      room.players[0]!.mysteryKind = kind;
      room.submitMystery(room.players[0]!.id, 'play');
      skipSolos(room);
    } else if (mode === 'ffa') {
      for (const player of room.players) room.placePlayer(player.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = FFA_MINI_GAME_KINDS.filter((item) => item !== kind);
      skipSolos(room);
    } else {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((item) => item !== kind);
      skipSolos(room);
      room.submitEncounter(room.players[0]!.id, 'fight');
      room.submitEncounter(room.players[1]!.id, 'fight');
    }
    if (room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(room.murdererId!); } catch { /* optional */ }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    }
    const game = room.miniGames.find((item) => item.kind === kind);
    if (game) return { room, game };
  }
  throw new Error(`Could not roll ${kind} ${mode}`);
}

describe('blind clock countdown', () => {
  it('maps explain, 3-2-1, GO, and running from shared timestamps', () => {
    const startedAt = 10_000;
    const explainUntil = startedAt + BLIND_EXPLAIN_MS;
    const goAt = explainUntil + BLIND_COUNTDOWN_MS;
    const clock = { explainUntil, goAt, endsAt: startedAt + BLIND_DURATION_MS };
    expect(blindClockPhase(startedAt, clock)).toBe('explain');
    expect(blindCountdownValue(explainUntil, explainUntil, goAt)).toBe(3);
    expect(blindClockPhase(explainUntil, clock)).toBe('countdown');
    expect(blindCountdownValue(explainUntil + 1000, explainUntil, goAt)).toBe(2);
    expect(blindCountdownValue(explainUntil + 2000, explainUntil, goAt)).toBe(1);
    expect(blindClockPhase(goAt, clock)).toBe('go');
    expect(blindClockPhase(goAt + 800, clock)).toBe('running');
    expect(blindCountdownValue(goAt, explainUntil, goAt)).toBeNull();
  });

  it('starts the hidden clock at GO and ignores the explanation and countdown', () => {
    const { room, game } = forceKind('blind', '1v1');
    const clock = game.blindClock!;
    expect(clock.targetMs).toBe(BLIND_TARGET_MS);
    expect(clock.explainUntil).toBe(game.playStartsAt + BLIND_EXPLAIN_MS);
    expect(clock.goAt).toBe(clock.explainUntil + BLIND_COUNTDOWN_MS);
    expect(game.durationMs).toBe(BLIND_DURATION_MS);
    expect(room.phaseEndsAt).toBeGreaterThanOrEqual(clock.goAt + BLIND_TARGET_MS);

    const prompt = room.syncFor(game.playerIds[0]!, false).private?.prompt.miniGame;
    expect(prompt?.blindClock?.goAt).toBe(clock.goAt);
    expect(room.toPublicState(game.startedAt).miniGames[0]?.blindClock?.goAt).toBe(clock.goAt);

    expect(() => room.submitMinigame(game.playerIds[0]!, { gameId: game.id, elapsedMs: 1200 }, clock.explainUntil)).toThrow('Wait for GO');
    expect(() => room.submitMinigame(game.playerIds[0]!, { gameId: game.id, elapsedMs: 400 }, clock.goAt - 200)).toThrow('Wait for GO');

    room.submitMinigame(game.playerIds[0]!, { gameId: game.id, elapsedMs: 7000 }, clock.goAt + 7000);
    expect(game.submitted[game.playerIds[0]!]).toBe(true);
    expect(game.results[game.playerIds[0]!]).toBe(10000);
    const feedback = room.syncFor(game.playerIds[0]!, false).private?.prompt.miniGame?.answerFeedback;
    expect(feedback?.message).toBe('Target: 7.0s · You stopped at 7.0s (off by 0.0s)');
  });

  it('holds bots until after GO plus their stop time', () => {
    const { room, game } = forceKind('blind', '1v1');
    const bot = room.players.find((player) => player.id === game.playerIds[0]!)!;
    bot.isBot = true;
    game.blindClock!.botStopMs[bot.id] = 6800;
    room.tapToStart(bot.id, game.id, game.playStartsAt);
    const clock = game.blindClock!;

    room.actBots(clock.goAt - 1);
    expect(game.submitted[bot.id]).toBeFalsy();
    room.actBots(clock.goAt + 100);
    expect(game.submitted[bot.id]).toBeFalsy();
    expect(room.actBots(clock.goAt + 6800)).toBe(true);
    expect(game.submitted[bot.id]).toBe(true);
    expect(game.results[bot.id]).toBe(10000 - 200);
  });

  it('treats a timeout before anyone stops as a no-show after the countdown window', () => {
    const { room, game } = forceKind('blind', '1v1');
    const clock = game.blindClock!;
    room.tick(clock.goAt + 1000);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    room.expirePhase(game.playStartsAt + game.durationMs);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    const contest = room.toPublicState().roundWashup?.contests[0];
    expect(contest?.kind).toBe('blind');
    expect(contest?.players.every((row) => row.noShow)).toBe(true);
  });
});
