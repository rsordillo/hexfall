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
  danger: boolean;
  revealed: boolean;
  collapsed: boolean;
  cracking: boolean;
  mysteryAvailableAtRound: number;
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

export function hexBoardLabel(q: number, r: number): string {
  const ordered = [...generateAxialGrid(2)].sort(
    (a, b) => hexRing(a.q, a.r) - hexRing(b.q, b.r) || a.q - b.q || a.r - b.r,
  );
  const index = ordered.findIndex((h) => h.q === q && h.r === r);
  return index >= 0 ? String(index + 1) : `${q},${r}`;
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

function walkRing(start: Axial, ring: number, steps: number): Axial[] {
  const ordered: Axial[] = [start];
  let current = start;
  const clockwise: Axial[] = [
    { q: 0, r: 1 },
    { q: -1, r: 1 },
    { q: -1, r: 0 },
    { q: 0, r: -1 },
    { q: 1, r: -1 },
    { q: 1, r: 0 },
  ];
  for (let i = 0; i < steps; i++) {
    const next = clockwise
      .map((d) => ({ q: current.q + d.q, r: current.r + d.r }))
      .find((h) => hexRing(h.q, h.r) === ring && !ordered.some((o) => sameHex(o, h)));
    if (!next) break;
    ordered.push(next);
    current = next;
  }
  return ordered;
}

/** Outer ring in clockwise order starting at (2, -2) for even spawn spreading. */
export function outerRingOrdered(): Axial[] {
  return walkRing({ q: 2, r: -2 }, 2, 11);
}

/** Inner ring in clockwise order starting at (1, -1) for even small-group spawns. */
export function innerRingOrdered(): Axial[] {
  return walkRing({ q: 1, r: -1 }, 1, 5);
}

export function usesSmallBoard(playerCount: number): boolean {
  return startingActiveHexCount(playerCount) <= 7;
}

export function startingActiveHexCount(playerCount: number): number {
  return Math.min(19, Math.max(3, playerCount + 4));
}

export function startingBlankHexCount(playerCount: number): number {
  return 19 - startingActiveHexCount(playerCount);
}

export function selectStartingActiveKeys(playerCount: number, rng: Rng): Set<string> {
  const target = startingActiveHexCount(playerCount);
  const active = new Set<string>(['0,0']);
  while (active.size < target) {
    const frontier: Axial[] = [];
    for (const key of active) {
      const [q, r] = key.split(',').map(Number);
      for (const next of neighbors(q!, r!)) {
        if (hexRing(next.q, next.r) > 2) continue;
        if (active.has(hexKey(next.q, next.r))) continue;
        if (!frontier.some((hex) => sameHex(hex, next))) frontier.push(next);
      }
    }
    if (frontier.length === 0) break;
    const minRing = Math.min(...frontier.map((hex) => hexRing(hex.q, hex.r)));
    const inner = frontier.filter((hex) => hexRing(hex.q, hex.r) === minRing);
    const pick = rng.pick(inner.length > 0 ? inner : frontier);
    active.add(hexKey(pick.q, pick.r));
  }
  return active;
}

export function spawnPositions(count: number, rng: Rng, activeKeys?: Set<string>): Axial[] {
  const allowed = activeKeys ?? selectStartingActiveKeys(count, rng);
  const active = generateAxialGrid(2).filter((hex) => allowed.has(hexKey(hex.q, hex.r)) && !(hex.q === 0 && hex.r === 0));
  const pool = active.length > 0 ? active : innerRingOrdered().filter((hex) => allowed.has(hexKey(hex.q, hex.r)));
  const ordered = pool.length > 0 ? pool : [{ q: 0, r: 0 }];
  const offset = rng.int(ordered.length);
  const rotated = ordered.map((_, i) => ordered[(i + offset) % ordered.length]!);
  const positions: Axial[] = [];
  for (let i = 0; i < count; i++) {
    positions.push(rotated[i % rotated.length]!);
  }
  return positions;
}

/** Balanced pool for the 18 inner + outer hexes. Centre Sanctuary is fixed separately. */
export const RING_TILE_BAG: TileKind[] = [
  'wood', 'wood', 'wood', 'wood',
  'food', 'food', 'food', 'food',
  'iron', 'iron', 'iron',
  'safe', 'safe', 'safe',
  'trap', 'trap', 'trap', 'trap',
];

export function generateMap(rng: Rng, playerCount = 6): MapHex[] {
  const coords = generateAxialGrid(2);
  const ringCoords = coords.filter((c) => !(c.q === 0 && c.r === 0));
  const tiles = rng.shuffle(RING_TILE_BAG);
  const tileByKey = new Map(ringCoords.map((c, i) => [hexKey(c.q, c.r), tiles[i]!]));
  const activeKeys = selectStartingActiveKeys(playerCount, rng);
  const dangerResources: TileKind[] = ['wood', 'food', 'iron'];
  return coords.map((c) => {
    const raw = c.q === 0 && c.r === 0 ? 'safe' : tileByKey.get(hexKey(c.q, c.r))!;
    const danger = raw === 'trap';
    return {
      q: c.q,
      r: c.r,
      ring: hexRing(c.q, c.r) as 0 | 1 | 2,
      tile: danger ? rng.pick(dangerResources) : raw,
      danger,
      revealed: false,
      collapsed: !activeKeys.has(hexKey(c.q, c.r)),
      cracking: false,
      mysteryAvailableAtRound: 1,
    };
  });
}

export function isHexActive(hex: MapHex): boolean {
  return !hex.collapsed;
}

export function activeHexes(map: MapHex[]): MapHex[] {
  return map.filter((h) => isHexActive(h));
}

export function currentActiveRing(map: MapHex[]): 0 | 1 | 2 {
  const rings = activeHexes(map).map((h) => h.ring);
  if (rings.length === 0) return 0;
  return Math.max(...rings) as 0 | 1 | 2;
}

export function onlyCentreRemains(map: MapHex[]): boolean {
  const active = activeHexes(map);
  return active.length === 1 && active[0]!.q === 0 && active[0]!.r === 0;
}

export function onlyOneHexRemains(map: MapHex[]): boolean {
  return activeHexes(map).length === 1;
}

export function crackingDropCount(startingPlayers: number, round: number, livingPlayers: number): number {
  if (startingPlayers <= 5) return round >= 2 ? 1 : 0;
  if (startingPlayers <= 10) return round >= 2 ? 3 : 0;
  if (startingPlayers <= 15) return round >= 2 ? 2 : 0;
  if (round < 3) return 0;
  return livingPlayers <= 10 ? 3 : 2;
}

function hexByKey(map: MapHex[], key: string): MapHex | undefined {
  return map.find((h) => hexKey(h.q, h.r) === key);
}

function isActiveKey(map: MapHex[], key: string, doomed: Set<string>): boolean {
  if (doomed.has(key)) return false;
  const hex = hexByKey(map, key);
  return Boolean(hex && isHexActive(hex));
}

export function remainingConnectedFromCentre(map: MapHex[], doomed: Iterable<string> = []): boolean {
  const doomedSet = doomed instanceof Set ? doomed : new Set(doomed);
  const remaining = map.filter((h) => isHexActive(h) && !doomedSet.has(hexKey(h.q, h.r)));
  if (remaining.length === 0) return false;
  const centre = remaining.find((h) => h.q === 0 && h.r === 0);
  if (!centre) return false;
  const remainingKeys = new Set(remaining.map((h) => hexKey(h.q, h.r)));
  const seen = new Set<string>(['0,0']);
  const queue: Axial[] = [{ q: 0, r: 0 }];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const n of neighbors(current.q, current.r)) {
      const key = hexKey(n.q, n.r);
      if (!remainingKeys.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push(n);
    }
  }
  return seen.size === remainingKeys.size;
}

export function isPerimeterHex(hex: MapHex, map: MapHex[], doomed: Set<string> = new Set()): boolean {
  if (!isHexActive(hex) || doomed.has(hexKey(hex.q, hex.r))) return false;
  if (hex.q === 0 && hex.r === 0) return false;
  return neighbors(hex.q, hex.r).some((n) => {
    if (hexRing(n.q, n.r) > 2) return true;
    return !isActiveKey(map, hexKey(n.q, n.r), doomed);
  });
}

function activeNeighborCount(hex: MapHex, map: MapHex[], doomed: Set<string>): number {
  return neighbors(hex.q, hex.r).filter((n) => isActiveKey(map, hexKey(n.q, n.r), doomed)).length;
}

/**
 * Pick up to `count` cracking tiles one by one with the match RNG.
 * Remaining active tiles must stay reachable from (0,0) after every marked tile falls.
 */
export function selectCrackingTiles(map: MapHex[], count: number, rng: Rng): MapHex[] {
  const selected: MapHex[] = [];
  const activeCount = activeHexes(map).length;
  if (count <= 0 || activeCount <= 1) return selected;
  const maxDrop = Math.min(count, activeCount - 1);

  while (selected.length < maxDrop) {
    const doomed = new Set(selected.map((h) => hexKey(h.q, h.r)));
    if (activeCount - doomed.size <= 1) break;
    const candidates = map.filter((hex) => {
      if (!isPerimeterHex(hex, map, doomed)) return false;
      const nextDoomed = new Set(doomed);
      nextDoomed.add(hexKey(hex.q, hex.r));
      if (activeCount - nextDoomed.size < 1) return false;
      return remainingConnectedFromCentre(map, nextDoomed);
    });
    if (candidates.length === 0) break;

    const maxRing = Math.max(...candidates.map((h) => h.ring));
    const outerFirst = candidates.filter((h) => h.ring === maxRing);
    const shuffled = rng.shuffle(outerFirst);
    shuffled.sort((a, b) => activeNeighborCount(a, map, doomed) - activeNeighborCount(b, map, doomed));
    const fewest = activeNeighborCount(shuffled[0]!, map, doomed);
    const varied = shuffled.filter((h) => activeNeighborCount(h, map, doomed) <= fewest + 1);
    selected.push(rng.pick(varied.length > 0 ? varied : shuffled));
  }
  return selected;
}

export function inwardPushTarget(from: Axial, map: MapHex[]): Axial {
  const active = activeHexes(map);
  const adj = neighbors(from.q, from.r)
    .map((n) => active.find((h) => sameHex(h, n)))
    .filter((h): h is MapHex => Boolean(h));
  const pool = adj.length > 0 ? adj : active;
  if (pool.length === 0) return { q: 0, r: 0 };
  pool.sort(
    (a, b) =>
      hexDistance(a, { q: 0, r: 0 }) - hexDistance(b, { q: 0, r: 0 }) ||
      hexRing(a.q, a.r) - hexRing(b.q, b.r) ||
      a.q - b.q ||
      a.r - b.r,
  );
  return { q: pool[0]!.q, r: pool[0]!.r };
}

export function legalMovesFor(from: Axial, map: MapHex[], range = 1): Axial[] {
  const here = map.find((h) => sameHex(h, from));
  if (!here || !isHexActive(here)) return [];
  const moves: Axial[] = [{ q: from.q, r: from.r }];
  const seen = new Set<string>([hexKey(from.q, from.r)]);
  let frontier: Axial[] = [{ q: from.q, r: from.r }];
  for (let step = 0; step < range; step++) {
    const next: Axial[] = [];
    for (const current of frontier) {
      for (const n of neighbors(current.q, current.r)) {
        const key = hexKey(n.q, n.r);
        if (seen.has(key)) continue;
        const hex = map.find((h) => sameHex(h, n));
        if (!hex || !isHexActive(hex)) continue;
        seen.add(key);
        moves.push({ q: n.q, r: n.r });
        next.push({ q: n.q, r: n.r });
      }
    }
    frontier = next;
  }
  return moves;
}
