import { HEX_TAP_MS } from '../../../shared/gameRules.ts';
import {
  HEX_TAP_END_BOMB_HOLD_MS,
  HEX_TAP_END_GOLD_HOLD_MS,
  HEX_TAP_END_SPAWN_MS,
  HEX_TAP_FIRST_SPAWN_MS,
  HEX_TAP_MIN_HOLD_MS,
  HEX_TAP_SOLO_PASS,
  HEX_TAP_START_BOMB_HOLD_MS,
  HEX_TAP_START_GOLD_HOLD_MS,
  HEX_TAP_START_SPAWN_MS,
  hexTapBeatAt,
  hexTapLiveBeat,
  hexTapBotReactionMs,
  hexTapHoldMs,
  hexTapSpawnIntervalMs,
} from '../../../shared/tap.ts';
import type { Rng } from './rng.ts';

export {
  HEX_TAP_MS,
  HEX_TAP_SOLO_PASS,
  HEX_TAP_START_GOLD_HOLD_MS,
  HEX_TAP_END_GOLD_HOLD_MS,
  HEX_TAP_START_BOMB_HOLD_MS,
  HEX_TAP_END_BOMB_HOLD_MS,
  HEX_TAP_START_SPAWN_MS,
  HEX_TAP_END_SPAWN_MS,
  HEX_TAP_MIN_HOLD_MS,
  hexTapBotReactionMs,
  hexTapHoldMs,
  hexTapSpawnIntervalMs,
};
export const HEX_TAP_COUNT = 7;
export const HEX_TAP_BOMB_CHANCE = 0.18;
export const HEX_TAP_MIN_GOLDS = 20;
export const HEX_TAP_MIN_BOMBS = 2;
/** Fastest gold dwell, kept as the playable floor check for older callers. */
export const HEX_TAP_GOLD_HOLD_MS = HEX_TAP_END_GOLD_HOLD_MS;
export const HEX_TAP_BOMB_HOLD_MS = HEX_TAP_END_BOMB_HOLD_MS;
export const HEX_TAP_SPAWN_MIN_MS = HEX_TAP_END_SPAWN_MS;

export type HexTapKind = 'gold' | 'bomb';

export interface HexTapBeat {
  id: number;
  hex: number;
  kind: HexTapKind;
  startMs: number;
  endMs: number;
}

function litHexes(beats: HexTapBeat[], atMs: number): Set<number> {
  return new Set(beats.filter((beat) => atMs >= beat.startMs && atMs <= beat.endMs).map((beat) => beat.hex));
}

export function generateHexTapSchedule(rng: Rng, durationMs = HEX_TAP_MS): HexTapBeat[] {
  const beats: HexTapBeat[] = [];
  let t = HEX_TAP_FIRST_SPAWN_MS;
  let id = 0;
  while (t + HEX_TAP_MIN_HOLD_MS <= durationMs) {
    const bomb = rng.next() < HEX_TAP_BOMB_CHANCE;
    const kind: HexTapKind = bomb ? 'bomb' : 'gold';
    const hold = hexTapHoldMs(kind, t, durationMs);
    if (t + hold > durationMs) break;
    const busy = litHexes(beats, t);
    let hex = rng.int(HEX_TAP_COUNT);
    for (let step = 0; step < HEX_TAP_COUNT && busy.has(hex); step++) hex = (hex + 1) % HEX_TAP_COUNT;
    beats.push({
      id,
      hex,
      kind,
      startMs: t,
      endMs: t + hold,
    });
    id += 1;
    t += hexTapSpawnIntervalMs(t, durationMs);
  }
  ensureHexTapMix(beats, durationMs);
  return beats;
}

function ensureHexTapMix(beats: HexTapBeat[], durationMs: number): void {
  const golds = () => beats.filter((beat) => beat.kind === 'gold').length;
  const bombs = () => beats.filter((beat) => beat.kind === 'bomb').length;
  for (let i = beats.length - 1; i >= 0 && golds() < HEX_TAP_MIN_GOLDS && bombs() > HEX_TAP_MIN_BOMBS; i--) {
    const beat = beats[i]!;
    if (beat.kind !== 'bomb') continue;
    const goldHold = hexTapHoldMs('gold', beat.startMs, durationMs);
    if (beat.startMs + goldHold > durationMs) continue;
    beat.kind = 'gold';
    beat.endMs = beat.startMs + goldHold;
  }
  for (let i = 1; i < beats.length - 1 && bombs() < HEX_TAP_MIN_BOMBS && golds() > HEX_TAP_MIN_GOLDS; i++) {
    const beat = beats[i]!;
    if (beat.kind !== 'gold') continue;
    beat.kind = 'bomb';
    beat.endMs = Math.min(durationMs, beat.startMs + hexTapHoldMs('bomb', beat.startMs, durationMs));
  }
}

export function activeHexTapBeat(
  schedule: HexTapBeat[],
  hex: number,
  elapsedMs: number,
  tappedIds: Iterable<number> = [],
): HexTapBeat | undefined {
  return hexTapLiveBeat(schedule, hex, elapsedMs, tappedIds);
}

export function applyHexTapScore(score: number, kind: HexTapKind): number {
  return score + (kind === 'gold' ? 1 : -1);
}

export function hexTapWinner(scores: Record<string, number>, playerIds: string[]): string | null {
  if (playerIds.length === 0) return null;
  const ranked = [...playerIds].sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
  if (playerIds.length > 1 && (scores[ranked[0]!] ?? 0) === (scores[ranked[1]!] ?? 0)) return null;
  return ranked[0] ?? null;
}

export function hexTapSoloPassed(score: number, target = HEX_TAP_SOLO_PASS): boolean {
  return score >= target;
}

export function hexTapBrawlMessage(
  scores: Record<string, number>,
  playerIds: string[],
  playerId: string,
): string {
  const mine = scores[playerId] ?? 0;
  const values = playerIds.map((id) => scores[id] ?? 0);
  const top = Math.max(...values);
  const bottom = Math.min(...values);
  const topCount = values.filter((score) => score === top).length;
  const bottomCount = values.filter((score) => score === bottom).length;
  if (mine === top) return topCount === 1 ? 'You won!' : 'Tie';
  if (mine === bottom && bottomCount === 1 && bottom !== top) return 'You lose';
  return 'Safe!';
}
