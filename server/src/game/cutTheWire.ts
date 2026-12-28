import {
  CUT_THE_WIRE_TURN_MS,
  cutTheWireColor,
  cutTheWireCount,
  remainingWireIndexes,
  type CutTheWirePublicWire,
} from '../../../shared/cutTheWire.ts';
import type { Rng } from './rng.ts';

export { CUT_THE_WIRE_TURN_MS, cutTheWireCount, remainingWireIndexes };

export function createCutTheWireRound(playerIds: string[], rng: Rng): {
  wires: CutTheWirePublicWire[];
  liveIndex: number;
  turnOrder: string[];
} {
  const count = cutTheWireCount(playerIds.length);
  const wires = Array.from({ length: count }, (_, index) => {
    const color = cutTheWireColor(index);
    return {
      index,
      colorId: color.id,
      name: color.name,
      fill: color.fill,
      ink: color.ink,
      cut: false,
      live: false,
    };
  });
  return {
    wires,
    liveIndex: rng.int(count),
    turnOrder: rng.shuffle(playerIds),
  };
}

export function currentCutTheWirePlayer(turnOrder: string[], turnIndex: number): string | null {
  if (turnOrder.length === 0) return null;
  return turnOrder[turnIndex % turnOrder.length] ?? null;
}

export function pickRandomRemainingWire(cut: boolean[], rng: Rng): number | null {
  const remaining = remainingWireIndexes(cut);
  if (remaining.length === 0) return null;
  return rng.pick(remaining);
}
