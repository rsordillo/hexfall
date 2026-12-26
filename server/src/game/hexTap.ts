import type { Rng } from './rng.ts';

export const HEX_TAP_MS = 10_000;
export const HEX_TAP_COUNT = 7;
export const HEX_TAP_SOLO_PASS = 6;
export const HEX_TAP_GOLD_HOLD_MS = 1050;
export const HEX_TAP_BOMB_HOLD_MS = 820;

export type HexTapKind = 'gold' | 'bomb';

export interface HexTapBeat {
  id: number;
  hex: number;
  kind: HexTapKind;
  startMs: number;
  endMs: number;
}

export function generateHexTapSchedule(rng: Rng, durationMs = HEX_TAP_MS): HexTapBeat[] {
  const beats: HexTapBeat[] = [];
  let t = 280;
  let id = 0;
  while (t < durationMs - 500) {
    const bomb = rng.next() < 0.22;
    const hold = bomb ? HEX_TAP_BOMB_HOLD_MS : HEX_TAP_GOLD_HOLD_MS;
    beats.push({
      id,
      hex: rng.int(HEX_TAP_COUNT),
      kind: bomb ? 'bomb' : 'gold',
      startMs: t,
      endMs: Math.min(durationMs, t + hold),
    });
    id += 1;
    t += 540 + rng.int(160);
  }
  return beats;
}

export function activeHexTapBeat(schedule: HexTapBeat[], hex: number, elapsedMs: number): HexTapBeat | undefined {
  return schedule.find((beat) => beat.hex === hex && elapsedMs >= beat.startMs && elapsedMs <= beat.endMs);
}

export function applyHexTapScore(score: number, kind: HexTapKind): number {
  return score + (kind === 'gold' ? 1 : -1);
}
