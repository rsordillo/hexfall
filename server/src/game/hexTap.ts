import { HEX_TAP_MS } from '../../../shared/gameRules.ts';
import { HEX_TAP_SOLO_PASS, hexTapBeatAt } from '../../../shared/tap.ts';
import type { Rng } from './rng.ts';

export { HEX_TAP_MS, HEX_TAP_SOLO_PASS };
export const HEX_TAP_COUNT = 7;
export const HEX_TAP_GOLD_HOLD_MS = 480;
export const HEX_TAP_BOMB_HOLD_MS = 420;
export const HEX_TAP_SPAWN_MIN_MS = 220;
export const HEX_TAP_SPAWN_JITTER_MS = 50;
export const HEX_TAP_BOMB_CHANCE = 0.22;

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
  let t = 160;
  let id = 0;
  while (t < durationMs - 260) {
    const bomb = rng.next() < HEX_TAP_BOMB_CHANCE;
    const hold = bomb ? HEX_TAP_BOMB_HOLD_MS : HEX_TAP_GOLD_HOLD_MS;
    const busy = litHexes(beats, t);
    let hex = rng.int(HEX_TAP_COUNT);
    for (let step = 0; step < HEX_TAP_COUNT && busy.has(hex); step++) hex = (hex + 1) % HEX_TAP_COUNT;
    beats.push({
      id,
      hex,
      kind: bomb ? 'bomb' : 'gold',
      startMs: t,
      endMs: Math.min(durationMs, t + hold),
    });
    id += 1;
    t += HEX_TAP_SPAWN_MIN_MS + rng.int(HEX_TAP_SPAWN_JITTER_MS + 1);
  }
  return beats;
}

export function activeHexTapBeat(schedule: HexTapBeat[], hex: number, elapsedMs: number): HexTapBeat | undefined {
  return hexTapBeatAt(schedule, hex, elapsedMs);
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
