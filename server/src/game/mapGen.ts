import type { Axial, TileKind } from '../../../shared/types.ts';
import type { Rng } from './rng.ts';

export const HEX_DIRS: Axial[] = [
  { q: 1, r: 0 },
  { q: 1, r: -1 },
  { q: 0, r: -1 },
  { q: -1, r: 0 },
  { q: -1, r: 1 },
  { q: 0, r: 1 },
];

export interface MapHex {
  q: number;
  r: number;
  ring: 0 | 1 | 2;
  tile: TileKind;
  revealed: boolean;
  collapsed: boolean;
}

export function hexKey(q: number, r: number): string {
  return `${q},${r}`;
}

export function hexRing(q: number, r: number): number {
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(-q - r));
}

export function hexDistance(a: Axial, b: Axial): number {
  return (Math.abs(a.q - b.q) + Math.abs(a.q + a.r - b.q - b.r) + Math.abs(a.r - b.r)) / 2;
}

export function generateAxialGrid(radius = 2): Axial[] {
  const hexes: Axial[] = [];
  for (let q = -radius; q <= radius; q++) {
    const rMin = Math.max(-radius, -q - radius);
    const rMax = Math.min(radius, -q + radius);
    for (let r = rMin; r <= rMax; r++) {
      hexes.push({ q, r });
    }
  }
  return hexes;
}

export function neighbors(q: number, r: number): Axial[] {
  return HEX_DIRS.map((d) => ({ q: q + d.q, r: r + d.r }));
}

export function isAdjacent(a: Axial, b: Axial): boolean {
  return HEX_DIRS.some((d) => a.q + d.q === b.q && a.r + d.r === b.r);
}

export function sameHex(a: Axial, b: Axial): boolean {
  return a.q === b.q && a.r === b.r;
}

export function ringHexes(ring: number): Axial[] {
  return generateAxialGrid(2).filter((h) => hexRing(h.q, h.r) === ring);
}

export function spawnPositions(count: number, rng: Rng): Axial[] {
  const pool = rng.shuffle(ringHexes(2));
  return Array.from({ length: count }, (_, i) => pool[i % pool.length]!);
}

/** Balanced pool for the 18 inner + outer hexes. Centre Sanctuary is fixed separately. */
export const RING_TILE_BAG: TileKind[] = [
  'wood', 'wood', 'wood', 'wood', 'wood',
  'food', 'food', 'food', 'food', 'food',
  'iron', 'iron', 'iron', 'iron',
  'safe', 'safe',
  'trap', 'trap',
];

export function generateMap(rng: Rng): MapHex[] {
  const coords = generateAxialGrid(2);
  const ringCoords = coords.filter((c) => !(c.q === 0 && c.r === 0));
  const tiles = rng.shuffle(RING_TILE_BAG);
  const tileByKey = new Map(ringCoords.map((c, i) => [hexKey(c.q, c.r), tiles[i]!]));
  return coords.map((c) => ({
    q: c.q,
    r: c.r,
    ring: hexRing(c.q, c.r) as 0 | 1 | 2,
    tile: c.q === 0 && c.r === 0 ? 'safe' : tileByKey.get(hexKey(c.q, c.r))!,
    revealed: c.q === 0 && c.r === 0,
    collapsed: false,
  }));
}

export function activeRingForRound(round: number): 0 | 1 | 2 {
  if (round <= 4) return 2;
  if (round <= 6) return 1;
  return 0;
}

export function isHexActive(hex: MapHex, round: number): boolean {
  if (hex.collapsed) return false;
  return hex.ring <= activeRingForRound(round);
}

export function inwardPushTarget(from: Axial, map: MapHex[], round: number): Axial {
  const active = map.filter((h) => isHexActive(h, round));
  const adj = neighbors(from.q, from.r)
    .map((n) => active.find((h) => sameHex(h, n)))
    .filter((h): h is MapHex => Boolean(h));
  if (adj.length > 0) {
    adj.sort((a, b) => a.q - b.q || a.r - b.r);
    return { q: adj[0]!.q, r: adj[0]!.r };
  }
  const centre = active.find((h) => h.q === 0 && h.r === 0) ?? active[0];
  return centre ? { q: centre.q, r: centre.r } : { q: 0, r: 0 };
}

export function legalMovesFor(from: Axial, map: MapHex[], round: number): Axial[] {
  const here = map.find((h) => sameHex(h, from));
  const moves: Axial[] = [];
  if (here && isHexActive(here, round)) {
    moves.push({ q: from.q, r: from.r });
  }
  for (const n of neighbors(from.q, from.r)) {
    const hex = map.find((h) => sameHex(h, n));
    if (hex && isHexActive(hex, round)) moves.push({ q: n.q, r: n.r });
  }
  return moves;
}
