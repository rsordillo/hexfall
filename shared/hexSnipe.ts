export const HEX_SNIPE_HIDE_MS = 12_000;
export const HEX_SNIPE_FIRE_MS = 12_000;
export const HEX_SNIPE_REVEAL_MS = 3_200;
export const HEX_SNIPE_TOKEN_COUNT = 2;
export const HEX_SNIPE_SHOT_COUNT = 3;
export const HEX_SNIPE_CELL_COUNT = 7;

export interface HexSnipeCell {
  index: number;
  q: number;
  r: number;
}

/** Center hex plus the six surrounding ring hexes, matching the axial map layout. */
export const HEX_SNIPE_CELLS: HexSnipeCell[] = [
  { index: 0, q: 0, r: 0 },
  { index: 1, q: 1, r: 0 },
  { index: 2, q: 1, r: -1 },
  { index: 3, q: 0, r: -1 },
  { index: 4, q: -1, r: 0 },
  { index: 5, q: -1, r: 1 },
  { index: 6, q: 0, r: 1 },
];

export function isHexSnipeCell(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < HEX_SNIPE_CELL_COUNT;
}

export function uniqueHexSnipeCells(values: unknown, expected: number): number[] | null {
  if (!Array.isArray(values) || values.length !== expected) return null;
  const cells: number[] = [];
  for (const value of values) {
    if (!isHexSnipeCell(value) || cells.includes(value)) return null;
    cells.push(value);
  }
  return cells;
}

export function hexSnipeHits(shots: number[], tokens: number[]): number {
  return shots.filter((shot) => tokens.includes(shot)).length;
}

export function hexSnipePixel(q: number, r: number, size: number) {
  return {
    x: size * (1.5 * q),
    y: size * ((Math.sqrt(3) / 2) * q + Math.sqrt(3) * r),
  };
}

export function hexSnipePoints(cx: number, cy: number, size: number) {
  const pts: string[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i);
    pts.push(`${cx + size * Math.cos(angle)},${cy + size * Math.sin(angle)}`);
  }
  return pts.join(' ');
}
