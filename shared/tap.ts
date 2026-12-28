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

function latestBeat<T extends { startMs: number; endMs: number }>(beats: T[]): T | undefined {
  if (beats.length === 0) return undefined;
  return beats.reduce((best, beat) => (beat.startMs >= best.startMs ? beat : best));
}

export function hexTapBeatAt<T extends { hex: number; startMs: number; endMs: number }>(
  schedule: T[],
  hex: number,
  elapsedMs: number,
  graceMs = HEX_TAP_HIT_GRACE_MS,
): T | undefined {
  const elapsed = roundMs(elapsedMs);
  const active = schedule.filter((beat) => beat.hex === hex && elapsed >= beat.startMs && elapsed <= beat.endMs);
  const live = latestBeat(active);
  if (live) return live;
  if (graceMs <= 0) return undefined;
  return latestBeat(schedule.filter((beat) => beat.hex === hex && elapsed > beat.endMs && elapsed <= beat.endMs + graceMs));
}

/** Prefer a still-open beat on this hex so an already-scored overlap cannot swallow the next tap. */
export function hexTapLiveBeat<T extends { id: number; hex: number; startMs: number; endMs: number }>(
  schedule: T[],
  hex: number,
  elapsedMs: number,
  tappedIds: Iterable<number> = [],
  graceMs = HEX_TAP_HIT_GRACE_MS,
): T | undefined {
  const tapped = tappedIds instanceof Set ? tappedIds : new Set(tappedIds);
  const elapsed = roundMs(elapsedMs);
  const active = schedule
    .filter((beat) => beat.hex === hex && elapsed >= beat.startMs && elapsed <= beat.endMs)
    .sort((a, b) => b.startMs - a.startMs);
  const openActive = active.find((beat) => !tapped.has(beat.id));
  if (openActive) return openActive;
  if (active.length > 0) return active[0];
  if (graceMs <= 0) return undefined;
  const grace = schedule
    .filter((beat) => beat.hex === hex && elapsed > beat.endMs && elapsed <= beat.endMs + graceMs)
    .sort((a, b) => b.endMs - a.endMs);
  return grace.find((beat) => !tapped.has(beat.id)) ?? grace[0];
}

export function speedTapAccepts(locked: boolean, now: number, endsAt: number): boolean {
  return !locked && now < endsAt;
}

export type PendingQuickDrawTaps = { penalties: number; scores: number };

/** Keep unacknowledged WAIT penalties and scoring taps separate across snapshots. */
export function reconcilePendingQuickDrawTaps(
  pending: PendingQuickDrawTaps,
  ack: { penaltyDelta: number; tapDelta: number },
): PendingQuickDrawTaps {
  const penaltyAcks = Math.max(0, ack.penaltyDelta);
  const scoreAcks = Math.max(0, ack.tapDelta + penaltyAcks);
  return {
    penalties: Math.max(0, pending.penalties - penaltyAcks),
    scores: Math.max(0, pending.scores - scoreAcks),
  };
}

export function pendingQuickDrawScore(serverTaps: number, pending: PendingQuickDrawTaps): number {
  return serverTaps - pending.penalties + pending.scores;
}

export const QUICK_DRAW_CLIENT_PENALTY_MS = 2000;

/** Apply the false-start lockout locally before the server snapshot arrives. */
export function quickDrawEffectiveUnlockAt(
  goAt: number,
  serverUnlockAt: number,
  localFalseStart: boolean,
  penaltyMs = QUICK_DRAW_CLIENT_PENALTY_MS,
): number {
  if (serverUnlockAt > goAt) return serverUnlockAt;
  return localFalseStart ? goAt + penaltyMs : serverUnlockAt;
}

export function hexTapPlayElapsed(durationMs: number, remainingMs: number): number {
  return Math.max(0, roundMs(durationMs - remainingMs));
}
