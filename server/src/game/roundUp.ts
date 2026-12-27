import type { Axial } from '../../../shared/types.ts';
import type { MapHex } from './mapGen.ts';
import { hexKey, isHexActive } from './mapGen.ts';
import type { Rng } from './rng.ts';

export const ROUND_UP_COUNT = 2;
export const ROUND_UP_MIN_ALIVE = 3;
export const MURDERER_MIN_PLAYERS = 4;
export const RECRUIT_MIN_PLAYERS = 8;
export const RECRUIT_LIVES = 4;

export interface RoundUpBox {
  q: number;
  r: number;
  spawnIndex: number;
}

export function scheduleRoundUpRounds(rng: Rng): [number, number] {
  const first = 2 + rng.int(3);
  const gap = 2 + rng.int(3);
  return [first, first + gap];
}

export function emptyRoundUpHexes(
  map: MapHex[],
  occupied: Iterable<Axial>,
): MapHex[] {
  const taken = new Set([...occupied].map((hex) => hexKey(hex.q, hex.r)));
  return map.filter((hex) => {
    if (!isHexActive(hex) || hex.collapsed || hex.cracking) return false;
    if (hex.q === 0 && hex.r === 0) return false;
    return !taken.has(hexKey(hex.q, hex.r));
  });
}

export function pickRoundUpHex(
  map: MapHex[],
  occupied: Iterable<Axial>,
  rng: Rng,
): Axial | null {
  const candidates = emptyRoundUpHexes(map, occupied);
  if (candidates.length === 0) return null;
  const hex = rng.pick(candidates);
  return { q: hex.q, r: hex.r };
}

export function canSpawnRoundUp(opts: {
  suddenDeath: boolean;
  showdown: boolean;
  livingCount: number;
  activeBox: RoundUpBox | null;
  spawnedCount: number;
  triggeredCount: number;
}): boolean {
  if (opts.suddenDeath || opts.showdown) return false;
  if (opts.livingCount < ROUND_UP_MIN_ALIVE) return false;
  if (opts.activeBox) return false;
  if (opts.spawnedCount >= ROUND_UP_COUNT && opts.triggeredCount >= opts.spawnedCount) return false;
  return opts.spawnedCount < ROUND_UP_COUNT || opts.triggeredCount < opts.spawnedCount;
}
