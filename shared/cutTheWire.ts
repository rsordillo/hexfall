export const CUT_THE_WIRE_TURN_MS = 8_000;
export const CUT_THE_WIRE_REVEAL_MS = 2_400;
export const CUT_THE_WIRE_MAX_WIRES = 8;
export const CUT_THE_WIRE_MIN_WIRES = 5;

export const CUT_THE_WIRE_COLORS = [
  { id: 'red', name: 'Red', fill: '#ef4444', ink: '#7f1d1d' },
  { id: 'blue', name: 'Blue', fill: '#3b82f6', ink: '#1e3a8a' },
  { id: 'yellow', name: 'Yellow', fill: '#facc15', ink: '#854d0e' },
  { id: 'green', name: 'Green', fill: '#22c55e', ink: '#14532d' },
  { id: 'purple', name: 'Purple', fill: '#a855f7', ink: '#581c87' },
  { id: 'orange', name: 'Orange', fill: '#f97316', ink: '#9a3412' },
  { id: 'cyan', name: 'Cyan', fill: '#22d3ee', ink: '#155e75' },
  { id: 'pink', name: 'Pink', fill: '#f472b6', ink: '#9d174d' },
] as const;

export type CutTheWireColorId = (typeof CUT_THE_WIRE_COLORS)[number]['id'];

export interface CutTheWirePublicWire {
  index: number;
  colorId: CutTheWireColorId;
  name: string;
  fill: string;
  ink: string;
  cut: boolean;
  live: boolean;
}

export function cutTheWireCount(playerCount: number): number {
  if (playerCount <= 4) return CUT_THE_WIRE_MIN_WIRES;
  return Math.min(CUT_THE_WIRE_MAX_WIRES, Math.max(CUT_THE_WIRE_MIN_WIRES, playerCount + 1));
}

export function cutTheWireColor(index: number) {
  return CUT_THE_WIRE_COLORS[index] ?? CUT_THE_WIRE_COLORS[0]!;
}

export function remainingWireIndexes(cut: boolean[]): number[] {
  return cut.flatMap((isCut, index) => (isCut ? [] : [index]));
}
