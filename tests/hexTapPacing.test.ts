import { describe, expect, it } from 'vitest';
import { generateHexTapSchedule, HEX_TAP_MS } from '../server/src/game/hexTap.ts';
import { createRng } from '../server/src/game/rng.ts';
import {
  HEX_TAP_BOT_REACTION_END_MS,
  HEX_TAP_BOT_REACTION_START_MS,
  HEX_TAP_END_GOLD_HOLD_MS,
  HEX_TAP_END_SPAWN_MS,
  HEX_TAP_MIN_HOLD_MS,
  HEX_TAP_MIN_SPAWN_MS,
  HEX_TAP_START_GOLD_HOLD_MS,
  HEX_TAP_START_SPAWN_MS,
  hexTapAccel,
  hexTapBotReactionMs,
  hexTapFeedbackMs,
  hexTapHoldMs,
  hexTapSpawnIntervalMs,
  hexTapTempo,
} from '../shared/tap.ts';

function average(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function spawnGaps(schedule: { startMs: number }[]): number[] {
  return schedule.slice(1).map((beat, index) => beat.startMs - schedule[index]!.startMs);
}

describe('hex tap progressive speed ramp', () => {
  it('starts slow and strictly accelerates spawn, hold, bot reaction, and feedback windows', () => {
    const samples = [0, 1500, 3000, 4500, 6000, 7500, 9000, 10500, 12000];
    expect(hexTapSpawnIntervalMs(0)).toBe(HEX_TAP_START_SPAWN_MS);
    expect(hexTapSpawnIntervalMs(HEX_TAP_MS)).toBe(HEX_TAP_END_SPAWN_MS);
    expect(hexTapHoldMs('gold', 0)).toBe(HEX_TAP_START_GOLD_HOLD_MS);
    expect(hexTapHoldMs('gold', HEX_TAP_MS)).toBe(HEX_TAP_END_GOLD_HOLD_MS);
    expect(hexTapBotReactionMs(0)).toBe(HEX_TAP_BOT_REACTION_START_MS);
    expect(hexTapBotReactionMs(HEX_TAP_MS)).toBe(HEX_TAP_BOT_REACTION_END_MS);
    expect(hexTapTempo(0)).toBe('Easy');
    expect(hexTapTempo(4500)).toBe('Faster');
    expect(hexTapTempo(11000)).toBe('Rapid');

    for (let i = 1; i < samples.length; i++) {
      const earlier = samples[i - 1]!;
      const later = samples[i]!;
      expect(hexTapAccel(later)).toBeGreaterThan(hexTapAccel(earlier));
      expect(hexTapSpawnIntervalMs(later)).toBeLessThan(hexTapSpawnIntervalMs(earlier));
      expect(hexTapHoldMs('gold', later)).toBeLessThan(hexTapHoldMs('gold', earlier));
      expect(hexTapHoldMs('bomb', later)).toBeLessThan(hexTapHoldMs('bomb', earlier));
      expect(hexTapBotReactionMs(later)).toBeLessThan(hexTapBotReactionMs(earlier));
      expect(hexTapFeedbackMs(later)).toBeLessThanOrEqual(hexTapFeedbackMs(earlier));
    }

    expect(hexTapSpawnIntervalMs(HEX_TAP_MS)).toBeGreaterThanOrEqual(HEX_TAP_MIN_SPAWN_MS);
    expect(hexTapHoldMs('gold', HEX_TAP_MS)).toBeGreaterThanOrEqual(HEX_TAP_MIN_HOLD_MS);
    expect(hexTapHoldMs('bomb', HEX_TAP_MS)).toBeGreaterThanOrEqual(HEX_TAP_MIN_HOLD_MS);
    expect(hexTapSpawnIntervalMs(0)).toBeGreaterThan(700);
    expect(hexTapHoldMs('gold', 0)).toBeGreaterThan(1000);
  });

  it('builds schedules whose early windows are slower than mid-round and finale windows', () => {
    for (const seed of [3, 7, 11, 19, 42, 99]) {
      const schedule = generateHexTapSchedule(createRng(seed));
      const golds = schedule.filter((beat) => beat.kind === 'gold');
      expect(schedule.length).toBeGreaterThanOrEqual(24);
      expect(golds.length).toBeGreaterThanOrEqual(20);

      const gaps = spawnGaps(schedule);
      const holds = schedule.map((beat) => beat.endMs - beat.startMs);
      const earlyGaps = gaps.filter((_, index) => schedule[index]!.startMs < 3500);
      const midGaps = gaps.filter((_, index) => schedule[index]!.startMs >= 3500 && schedule[index]!.startMs < 8000);
      const lateGaps = gaps.filter((_, index) => schedule[index]!.startMs >= 8000);
      const earlyHolds = holds.filter((_, index) => schedule[index]!.startMs < 3500);
      const midHolds = holds.filter((_, index) => schedule[index]!.startMs >= 3500 && schedule[index]!.startMs < 8000);
      const lateHolds = holds.filter((_, index) => schedule[index]!.startMs >= 8000);

      expect(average(earlyGaps)).toBeGreaterThan(average(midGaps));
      expect(average(midGaps)).toBeGreaterThan(average(lateGaps));
      expect(average(earlyHolds)).toBeGreaterThan(average(midHolds));
      expect(average(midHolds)).toBeGreaterThan(average(lateHolds));
      expect(Math.min(...holds)).toBeGreaterThanOrEqual(HEX_TAP_MIN_HOLD_MS);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(HEX_TAP_MIN_SPAWN_MS);
      expect(schedule.every((beat) => beat.endMs <= HEX_TAP_MS)).toBe(true);

      for (let i = 1; i < gaps.length; i++) {
        expect(gaps[i]!).toBeLessThanOrEqual(gaps[i - 1]!);
      }
      expect(holds[0]!).toBeGreaterThan(holds.at(-1)!);
      expect(schedule.filter((beat) => beat.kind === 'bomb').length).toBeGreaterThanOrEqual(2);
    }
  });
});
