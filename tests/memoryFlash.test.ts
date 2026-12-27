import { describe, expect, it } from 'vitest';
import {
  generateMemorySequence,
  MEMORY_DURATION_MS,
  MEMORY_FLASH_MS,
  MEMORY_INPUT_MS,
  MEMORY_INTRO_MS,
  MEMORY_PLAYBACK_MS,
  MEMORY_SEQUENCE_LENGTH,
  MEMORY_STEP_MS,
  MEMORY_STEP_OFF_MS,
  MEMORY_STEP_ON_MS,
  memorySequenceLength,
  memoryWatchMs,
} from '../server/src/game/memoryFlash.ts';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createRng } from '../server/src/game/rng.ts';
import { onlyOneHexRemains } from '../server/src/game/mapGen.ts';
import {
  finishMinigamesWithScores,
  finishSummary,
  makeRoom,
  readyAll,
  resolveEncountersPeacefully,
  skipSolos,
  stayAll,
} from './helpers.ts';

function forceMemoryDuel() {
  for (let seed = 700; seed < 860; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((item) => item !== 'memory');
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    const murderer = room.players.find((player) => player.role === 'MURDERER' && player.isAlive);
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(9_000);
    const game = room.miniGames[0];
    if (game?.kind === 'memory') return { room, game };
  }
  throw new Error('Could not roll a Memory Flash duel');
}

function forceMemoryBrawl() {
  for (let seed = 10; seed < 180; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== 'memory');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === 'memory');
    if (game) return { room, game };
  }
  throw new Error('Could not roll a Memory Flash brawl');
}

function forceMemoryMystery() {
  const room = makeRoom(3, 91);
  readyAll(room);
  const solo = room.players[0]!;
  room.placePlayer(solo.id, 0, 0);
  room.placePlayer(room.players[1]!.id, 1, 0);
  room.placePlayer(room.players[2]!.id, -1, 0);
  stayAll(room);
  solo.mysteryKind = 'memory';
  room.submitMystery(solo.id, 'play');
  skipSolos(room);
  resolveEncountersPeacefully(room);
  const game = room.miniGames.find((item) => item.mode === 'solo' && item.playerIds.includes(solo.id));
  if (game?.kind !== 'memory') throw new Error('Could not start a Mystery Game Memory Flash');
  return { room, solo, game };
}

function forceMemoryShowdown() {
  for (let seed = 200; seed < 360; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    for (const hex of room.map) hex.collapsed = !(hex.q === 0 && hex.r === 0);
    for (const player of room.players) {
      room.placePlayer(player.id, 0, 0);
      player.lives = 4;
    }
    if (room.phase === 'MOVEMENT') stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.phase === 'MINIGAMES_AND_BOXES') finishMinigamesWithScores(room, {});
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      if (room.phaseEndsAt == null) room.continueRound(room.round);
      else room.expirePhase(50_000);
    }
    if (!room.showdown || !onlyOneHexRemains(room.map)) continue;
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((item) => item !== 'memory');
    if (room.phase === 'NEXT_ROUND_READY') readyAll(room, 8_000);
    if (room.phase === 'MOVEMENT') stayAll(room, 9_000);
    skipSolos(room, 10_000);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(11_000);
    const game = room.miniGames[0];
    if (room.phase === 'MINIGAMES_AND_BOXES' && game?.kind === 'memory') return { room, game };
  }
  throw new Error('Could not roll a Showdown Memory Flash duel');
}

function tapSequence(
  room: ReturnType<typeof makeRoom>,
  playerId: string,
  game: { id: string; playStartsAt: number },
  taps: number[],
  startMs = 900,
) {
  taps.forEach((tap, index) => {
    room.submitMinigame(
      playerId,
      { gameId: game.id, memoryTap: tap, elapsedMs: startMs + index * 40 },
      game.playStartsAt + startMs + index * 40,
    );
  });
}

function expectMemoryStillOpen(room: ReturnType<typeof makeRoom>, playerId: string, tapped: number) {
  const priv = room.syncFor(playerId, false).private;
  const prompt = priv?.prompt.miniGame;
  expect(priv?.submittedMiniGame).toBe(false);
  expect(prompt?.kind).toBe('memory');
  expect(prompt?.locked).toBe(false);
  expect(prompt?.answerFeedback).toBeUndefined();
  expect(prompt?.memory?.sequence).toHaveLength(7);
  expect(room.miniGames.find((game) => game.playerIds.includes(playerId))?.memoryTaps[playerId]).toHaveLength(tapped);
}

describe('memory flash pacing', () => {
  it('always uses a 7-box chain and about half a second per highlight', () => {
    expect(MEMORY_SEQUENCE_LENGTH).toBe(7);
    expect(memorySequenceLength({ edgeActive: false, round: 1, suddenDeath: false })).toBe(7);
    expect(memorySequenceLength({ edgeActive: true, round: 8, suddenDeath: true })).toBe(7);
    expect(MEMORY_STEP_ON_MS).toBeGreaterThanOrEqual(400);
    expect(MEMORY_STEP_ON_MS).toBeLessThanOrEqual(500);
    expect(MEMORY_STEP_OFF_MS).toBeGreaterThanOrEqual(80);
    expect(MEMORY_STEP_OFF_MS).toBeLessThanOrEqual(120);
    expect(MEMORY_STEP_MS).toBeGreaterThanOrEqual(500);
    expect(MEMORY_STEP_MS).toBeLessThanOrEqual(620);
    expect(MEMORY_PLAYBACK_MS).toBe(7 * MEMORY_STEP_MS);
    expect(MEMORY_PLAYBACK_MS).toBeGreaterThanOrEqual(3500);
    expect(MEMORY_PLAYBACK_MS).toBeLessThanOrEqual(4500);
    expect(MEMORY_INTRO_MS).toBeGreaterThanOrEqual(2000);
    expect(MEMORY_INTRO_MS).toBeLessThanOrEqual(2500);
    const sequence = generateMemorySequence(createRng(11), MEMORY_SEQUENCE_LENGTH);
    expect(sequence).toHaveLength(7);
  });

  it('gives at least 15-20 seconds of input time after the intro and playback', () => {
    expect(MEMORY_INPUT_MS).toBeGreaterThanOrEqual(15_000);
    expect(MEMORY_INPUT_MS).toBeLessThanOrEqual(20_000);
    expect(MEMORY_FLASH_MS).toBe(MEMORY_INTRO_MS + MEMORY_PLAYBACK_MS);
    expect(MEMORY_DURATION_MS).toBe(MEMORY_FLASH_MS + MEMORY_INPUT_MS);
    expect(MEMORY_DURATION_MS - memoryWatchMs(7)).toBeGreaterThanOrEqual(15_000);
    expect(MEMORY_DURATION_MS).toBeGreaterThanOrEqual(MEMORY_INTRO_MS + 3500 + 15_000);
  });

  it('starts live Memory Flash contests with a 7-box sequence and a generous server timer', () => {
    const { room, game } = forceMemoryDuel();
    expect(game.durationMs).toBeGreaterThanOrEqual(MEMORY_DURATION_MS);
    expect(game.durationMs - MEMORY_FLASH_MS).toBeGreaterThanOrEqual(15_000);
    for (const player of room.players) {
      const sequence = game.memorySequences[player.id] ?? game.memorySequence;
      expect(sequence).toHaveLength(7);
      const prompt = room.syncFor(player.id, false).private?.prompt.miniGame;
      expect(prompt?.memory?.sequence).toHaveLength(7);
      expect(prompt?.memory?.flashMs).toBe(MEMORY_FLASH_MS);
      expect(prompt?.memory?.introMs).toBe(MEMORY_INTRO_MS);
      expect(prompt?.memory?.stepOnMs).toBe(MEMORY_STEP_ON_MS);
      expect(prompt?.durationMs).toBe(game.durationMs);
    }
    expect(room.phaseEndsAt! - game.playStartsAt).toBeGreaterThanOrEqual(game.durationMs);
  });

  it('uses the same 7-box chain and timer for Mystery Game Memory Flash', () => {
    const { room, solo, game } = forceMemoryMystery();
    expect(game.mode).toBe('solo');
    expect(game.memorySequences[solo.id]).toHaveLength(7);
    expect(game.durationMs - MEMORY_FLASH_MS).toBeGreaterThanOrEqual(15_000);
    expect(room.syncFor(solo.id, false).private?.prompt.miniGame?.memory?.sequence).toHaveLength(7);
  });

  it('keeps bot Memory Flash taps waiting until the intro and 7-box playback finish', () => {
    const { room, game } = forceMemoryDuel();
    const bot = room.players[0]!;
    bot.isBot = true;
    room.actBots(game.playStartsAt + 200);
    expect(game.memoryTaps[bot.id] ?? []).toHaveLength(0);
    room.actBots(game.playStartsAt + MEMORY_FLASH_MS + 200);
    expect(game.memoryTaps[bot.id] ?? []).toHaveLength(0);
    room.actBots(game.playStartsAt + MEMORY_FLASH_MS + 600);
    expect((game.memoryTaps[bot.id] ?? []).length).toBeGreaterThanOrEqual(1);
  });
});

describe('memory flash tap lock-in', () => {
  it('keeps a duel Memory Flash open after the first correct tap and only locks after all 7', () => {
    const { room, game } = forceMemoryDuel();
    const player = room.players[0]!;
    const sequence = game.memorySequences[player.id] ?? game.memorySequence;
    room.submitMinigame(player.id, { gameId: game.id, memoryTap: sequence[0]!, elapsedMs: 900 }, game.playStartsAt + 900);
    expectMemoryStillOpen(room, player.id, 1);
    tapSequence(room, player.id, game, sequence.slice(1), 940);
    const priv = room.syncFor(player.id, false).private;
    expect(game.memoryTaps[player.id]).toEqual(sequence);
    expect(game.submitted[player.id]).toBe(true);
    expect(priv?.submittedMiniGame).toBe(true);
    expect(priv?.prompt.miniGame?.locked).toBe(true);
    expect(priv?.prompt.miniGame?.answerFeedback?.correct).toBe(true);
    expect(priv?.prompt.miniGame?.memory?.sequence).toEqual(sequence);
  });

  it('does not treat a wrong first tap as a vanished contest; the sequence stays available for the result', () => {
    const { room, game } = forceMemoryDuel();
    const player = room.players[0]!;
    const sequence = game.memorySequences[player.id] ?? game.memorySequence;
    const wrong = (sequence[0]! + 1) % 9;
    room.submitMinigame(player.id, { gameId: game.id, memoryTap: wrong, elapsedMs: 400 }, game.playStartsAt + 400);
    const prompt = room.syncFor(player.id, false).private?.prompt.miniGame;
    expect(game.submitted[player.id]).toBe(true);
    expect(prompt?.kind).toBe('memory');
    expect(prompt?.locked).toBe(true);
    expect(prompt?.memory?.sequence).toEqual(sequence);
    expect(prompt?.answerFeedback?.correct).toBe(false);
    expect(prompt?.answerFeedback?.memoryTap).toBe(wrong);
    expect(prompt?.answerFeedback?.expectedTap).toBe(sequence[0]);
  });

  it('records seven Memory Flash taps in Brawl, Showdown, and Mystery Game without locking on tap 1', () => {
    const brawl = forceMemoryBrawl();
    expect(brawl.game.mode).toBe('brawl');
    const brawlPlayer = brawl.room.players[0]!;
    const brawlSeq = brawl.game.memorySequences[brawlPlayer.id] ?? brawl.game.memorySequence;
    brawl.room.submitMinigame(brawlPlayer.id, { gameId: brawl.game.id, memoryTap: brawlSeq[0]!, elapsedMs: 800 }, brawl.game.playStartsAt + 800);
    expectMemoryStillOpen(brawl.room, brawlPlayer.id, 1);
    tapSequence(brawl.room, brawlPlayer.id, brawl.game, brawlSeq.slice(1), 840);
    expect(brawl.game.memoryTaps[brawlPlayer.id]).toEqual(brawlSeq);

    const mystery = forceMemoryMystery();
    const mysterySeq = mystery.game.memorySequences[mystery.solo.id] ?? mystery.game.memorySequence;
    mystery.room.submitMinigame(mystery.solo.id, { gameId: mystery.game.id, memoryTap: mysterySeq[0]!, elapsedMs: 800 }, mystery.game.playStartsAt + 800);
    expectMemoryStillOpen(mystery.room, mystery.solo.id, 1);
    tapSequence(mystery.room, mystery.solo.id, mystery.game, mysterySeq.slice(1), 840);
    expect(mystery.game.memoryTaps[mystery.solo.id]).toEqual(mysterySeq);
    expect(mystery.game.submitted[mystery.solo.id]).toBe(true);

    const showdown = forceMemoryShowdown();
    expect(showdown.room.showdown).toBe(true);
    const showdownPlayer = showdown.room.players[0]!;
    const showdownSeq = showdown.game.memorySequences[showdownPlayer.id] ?? showdown.game.memorySequence;
    showdown.room.submitMinigame(showdownPlayer.id, { gameId: showdown.game.id, memoryTap: showdownSeq[0]!, elapsedMs: 800 }, showdown.game.playStartsAt + 800);
    expectMemoryStillOpen(showdown.room, showdownPlayer.id, 1);
    tapSequence(showdown.room, showdownPlayer.id, showdown.game, showdownSeq.slice(1), 840);
    expect(showdown.game.memoryTaps[showdownPlayer.id]).toEqual(showdownSeq);
  });
});
