import {
  HEX_SNIPE_CELL_COUNT,
  HEX_SNIPE_SHOT_COUNT,
  HEX_SNIPE_TOKEN_COUNT,
  hexSnipeHits,
  isHexSnipeCell,
  uniqueHexSnipeCells,
} from '../../../shared/hexSnipe.ts';
import type { Rng } from './rng.ts';

export {
  HEX_SNIPE_CELL_COUNT,
  HEX_SNIPE_SHOT_COUNT,
  HEX_SNIPE_TOKEN_COUNT,
  hexSnipeHits,
  isHexSnipeCell,
  uniqueHexSnipeCells,
};

export function fillHexSnipeCells(current: number[], needed: number, rng: Rng): number[] {
  const next = [...current];
  const open = Array.from({ length: HEX_SNIPE_CELL_COUNT }, (_, index) => index).filter((index) => !next.includes(index));
  while (next.length < needed && open.length > 0) {
    const pick = rng.pick(open);
    next.push(pick);
    open.splice(open.indexOf(pick), 1);
  }
  return next;
}

export function resolveHexSnipeWinner(
  hits: [number, number],
  lockMs: [number, number],
): { winnerIndex: 0 | 1 | null; draw: boolean } {
  if (hits[0] !== hits[1]) {
    return { winnerIndex: hits[0]! > hits[1]! ? 0 : 1, draw: false };
  }
  if (lockMs[0] !== lockMs[1]) {
    return { winnerIndex: lockMs[0]! < lockMs[1]! ? 0 : 1, draw: false };
  }
  return { winnerIndex: null, draw: true };
}
