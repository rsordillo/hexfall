import { HEX_TAP_MS } from './gameRules.ts';
import { roundMs } from './ms.ts';

export const HEX_TAP_HIT_GRACE_MS = 40;
export const HEX_TAP_SOLO_PASS = 16;

export const HEX_TAP_FIRST_SPAWN_MS = 240;
export const HEX_TAP_START_SPAWN_MS = 820;
export const HEX_TAP_END_SPAWN_MS = 170;
export const HEX_TAP_START_GOLD_HOLD_MS = 1_080;
export const HEX_TAP_END_GOLD_HOLD_MS = 330;
export const HEX_TAP_START_BOMB_HOLD_MS = 980;
export const HEX_TAP_END_BOMB_HOLD_MS = 310;
export const HEX_TAP_MIN_SPAWN_MS = 165;
export const HEX_TAP_MIN_HOLD_MS = 300;
export const HEX_TAP_BOT_REACTION_START_MS = 260;
export const HEX_TAP_BOT_REACTION_END_MS = 80;
export const HEX_TAP_ACCEL_POWER = 0.72;

export type HexTapTempo = 'Easy' | 'Faster' | 'Rapid';

function lerp(start: number, end: number, amount: number): number {
  return start + (end - start) * amount;
}

export function hexTapPaceProgress(elapsedMs: number, paceMs = HEX_TAP_MS): number {
  if (paceMs <= 0) return 1;
  return Math.min(1, Math.max(0, elapsedMs / paceMs));
}

/** Accelerating curve: slow opening, brisk mid-round, rapid finale. */
export function hexTapAccel(elapsedMs: number, paceMs = HEX_TAP_MS): number {
  return hexTapPaceProgress(elapsedMs, paceMs) ** HEX_TAP_ACCEL_POWER;
}

export function hexTapSpawnIntervalMs(elapsedMs: number, paceMs = HEX_TAP_MS): number {
  return Math.max(
    HEX_TAP_MIN_SPAWN_MS,
    Math.round(lerp(HEX_TAP_START_SPAWN_MS, HEX_TAP_END_SPAWN_MS, hexTapAccel(elapsedMs, paceMs))),
  );
}

export function hexTapHoldMs(kind: 'gold' | 'bomb', elapsedMs: number, paceMs = HEX_TAP_MS): number {
  const start = kind === 'bomb' ? HEX_TAP_START_BOMB_HOLD_MS : HEX_TAP_START_GOLD_HOLD_MS;
  const end = kind === 'bomb' ? HEX_TAP_END_BOMB_HOLD_MS : HEX_TAP_END_GOLD_HOLD_MS;
  return Math.max(HEX_TAP_MIN_HOLD_MS, Math.round(lerp(start, end, hexTapAccel(elapsedMs, paceMs))));
}

export function hexTapBotReactionMs(elapsedMs: number, paceMs = HEX_TAP_MS): number {
  return Math.max(
    HEX_TAP_BOT_REACTION_END_MS,
    Math.round(lerp(HEX_TAP_BOT_REACTION_START_MS, HEX_TAP_BOT_REACTION_END_MS, hexTapAccel(elapsedMs, paceMs))),
  );
}

export function hexTapTempo(elapsedMs: number, paceMs = HEX_TAP_MS): HexTapTempo {
  const heat = hexTapAccel(elapsedMs, paceMs);
  if (heat < 0.28) return 'Easy';
  if (heat < 0.68) return 'Faster';
  return 'Rapid';
}

export function hexTapFeedbackMs(elapsedMs: number, paceMs = HEX_TAP_MS): number {
  return Math.max(280, Math.min(520, Math.round(hexTapHoldMs('gold', elapsedMs, paceMs) * 0.5)));
}

export function hexTapHeatColor(elapsedMs: number, paceMs = HEX_TAP_MS): string {
  const heat = hexTapAccel(elapsedMs, paceMs);
  if (heat < 0.28) return '#166534';
  if (heat < 0.68) return '#b45309';
  return '#b91c1c';
}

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

/** Keep unacknowledged local tap deltas when a Quick Draw snapshot arrives. */
export function reconcilePendingTapDelta(pending: number, serverDelta: number): number {
  if (pending === 0 || serverDelta === 0) return pending;
  if (Math.sign(pending) !== Math.sign(serverDelta)) return 0;
  if (Math.abs(serverDelta) >= Math.abs(pending)) return 0;
  return pending - serverDelta;
}

export function hexTapPlayElapsed(durationMs: number, remainingMs: number): number {
  return Math.max(0, roundMs(durationMs - remainingMs));
}
