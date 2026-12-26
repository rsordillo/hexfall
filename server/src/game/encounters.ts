import type { Axial } from '../../../shared/types.ts';
import { hexKey } from './mapGen.ts';

export interface EncounterPlayer {
  id: string;
  isAlive: boolean;
  q: number;
  r: number;
}

export interface HexGroup {
  hex: Axial;
  playerIds: string[];
}

export function groupLivingByHex(players: EncounterPlayer[]): HexGroup[] {
  const groups = new Map<string, HexGroup>();
  for (const p of players) {
    if (!p.isAlive) continue;
    const key = hexKey(p.q, p.r);
    const existing = groups.get(key);
    if (existing) existing.playerIds.push(p.id);
    else groups.set(key, { hex: { q: p.q, r: p.r }, playerIds: [p.id] });
  }
  return [...groups.values()].map((g) => ({
    hex: g.hex,
    playerIds: [...g.playerIds].sort(),
  }));
}

export function classifyGroup(size: number, suddenDeath: boolean): 'solo' | 'pair' | 'brawl' {
  if (suddenDeath || size >= 3) return 'brawl';
  if (size === 2) return 'pair';
  return 'solo';
}

export function pairFightTriggered(a: 'truce' | 'fight' | null, b: 'truce' | 'fight' | null): boolean {
  return a === 'fight' || b === 'fight';
}
