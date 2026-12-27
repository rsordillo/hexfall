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
import { DUEL_MINI_GAME_KINDS, SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createRng } from '../server/src/game/rng.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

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

function forceMemorySolo() {
  for (let seed = 900; seed < 1040; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    const solo = room.players[0]!;
    room.placePlayer(solo.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 1, 0);
    room.placePlayer(room.players[2]!.id, -1, 0);
    stayAll(room);
    room.recentSoloKinds[solo.id] = SOLO_MINI_GAME_KINDS.filter((item) => item !== 'memory');
    solo.mysteryKind = 'memory';
    room.submitMystery(solo.id, 'open');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.mode === 'solo' && item.playerIds.includes(solo.id));
    if (game?.kind === 'memory') return { room, solo, game };
  }
  throw new Error('Could not roll a solo Memory Flash challenge');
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

  it('uses the same 7-box chain and timer for solo Memory Flash', () => {
    const { room, solo, game } = forceMemorySolo();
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
