import type { Rng } from './rng.ts';

export const HOT_POTATO_FUSE_MIN_MS = 10_000;
export const HOT_POTATO_FUSE_MAX_MS = 18_000;
export const HOT_POTATO_PASS_COOLDOWN_MS = 350;

export function hotPotatoFuseMs(rng: Rng): number {
  return HOT_POTATO_FUSE_MIN_MS + rng.int(HOT_POTATO_FUSE_MAX_MS - HOT_POTATO_FUSE_MIN_MS + 1);
}

export function canPassHotPotato(now: number, lastPassAt: number, cooldownMs = HOT_POTATO_PASS_COOLDOWN_MS): boolean {
  return now - lastPassAt >= cooldownMs;
}

export function hotPotatoPassReadyAt(lastPassAt: number, cooldownMs = HOT_POTATO_PASS_COOLDOWN_MS): number {
  return lastPassAt + cooldownMs;
}
