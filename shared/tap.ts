import { roundMs } from './ms.ts';

export const HEX_TAP_HIT_GRACE_MS = 40;
export const HEX_TAP_SOLO_PASS = 16;

export function reactionTapResult(
  greenAt: number | null,
  now: number,
): { falseStart: boolean; reactionMs: number } {
  if (greenAt == null || now < greenAt) return { falseStart: true, reactionMs: 0 };
  return { falseStart: false, reactionMs: Math.max(0, roundMs(now - greenAt)) };
}

export function hexTapBeatAt<T extends { hex: number; startMs: number; endMs: number }>(
  schedule: T[],
  hex: number,
  elapsedMs: number,
  graceMs = HEX_TAP_HIT_GRACE_MS,
): T | undefined {
  const elapsed = roundMs(elapsedMs);
  const active = schedule.find((beat) => beat.hex === hex && elapsed >= beat.startMs && elapsed <= beat.endMs);
  if (active) return active;
  if (graceMs <= 0) return undefined;
  return schedule.find((beat) => beat.hex === hex && elapsed > beat.endMs && elapsed <= beat.endMs + graceMs);
}

export function speedTapAccepts(locked: boolean, now: number, endsAt: number): boolean {
  return !locked && now < endsAt;
}

export function hexTapPlayElapsed(durationMs: number, remainingMs: number): number {
  return Math.max(0, roundMs(durationMs - remainingMs));
}
