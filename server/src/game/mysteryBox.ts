import type { MiniGameKind, ResourceKind, Resources } from '../../../shared/types.ts';
import { pickRotatingKind, SOLO_MINI_GAME_KINDS } from './miniGameRotation.ts';
import type { Rng } from './rng.ts';

export type MysteryRoll = 'resources' | 'challenge';

const RESOURCE_KINDS: ResourceKind[] = ['wood', 'food', 'iron'];

export function rollMysteryBox(rng: Rng): MysteryRoll {
  return rng.next() < 0.5 ? 'resources' : 'challenge';
}

export function grantRandomResources(resources: Resources, rng: Rng, count = 2): ResourceKind[] {
  const gained: ResourceKind[] = [];
  for (let i = 0; i < count; i++) {
    const kind = rng.pick(RESOURCE_KINDS);
    resources[kind] += 1;
    gained.push(kind);
  }
  return gained;
}

export function pickSoloChallenge(rng: Rng, recent: MiniGameKind[] = []): MiniGameKind {
  return pickRotatingKind(rng, SOLO_MINI_GAME_KINDS, recent);
}
