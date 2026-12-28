import { QUICK_DRAW_SPRINT_MS } from '../../../shared/gameRules.ts';

export { QUICK_DRAW_SPRINT_MS };
export const QUICK_DRAW_MIN_DELAY_MS = 2000;
export const QUICK_DRAW_MAX_DELAY_MS = 4000;
export const QUICK_DRAW_PENALTY_MS = 2000;
export const QUICK_DRAW_SOLO_TARGET = 35;
export const QUICK_DRAW_DURATION_MS = QUICK_DRAW_MAX_DELAY_MS + QUICK_DRAW_SPRINT_MS + 3000;

export function quickDrawDelayMs(rng: { int(maxExclusive: number): number }): number {
  return QUICK_DRAW_MIN_DELAY_MS + rng.int(QUICK_DRAW_MAX_DELAY_MS - QUICK_DRAW_MIN_DELAY_MS + 1);
}

/** False start locks scoring until 2s after GO. Extra WAIT taps do not stack more delay. */
export function quickDrawUnlockAt(goAt: number, penalties: number, penaltyMs = QUICK_DRAW_PENALTY_MS): number {
  return goAt + (penalties > 0 ? penaltyMs : 0);
}

export function quickDrawTapIsEarly(now: number, goAt: number): boolean {
  return now < goAt;
}

export function quickDrawTapCounts(now: number, goAt: number, endsAt: number, unlockAt: number): boolean {
  return now >= goAt && now >= unlockAt && now < endsAt;
}

export function quickDrawWinner(taps: Record<string, number>, playerIds: string[]): string | null {
  if (playerIds.length === 0) return null;
  const ranked = [...playerIds].sort((a, b) => (taps[b] ?? 0) - (taps[a] ?? 0));
  if (playerIds.length > 1 && (taps[ranked[0]!] ?? 0) === (taps[ranked[1]!] ?? 0)) return null;
  return ranked[0] ?? null;
}

export function quickDrawSoloPassed(taps: number, target = QUICK_DRAW_SOLO_TARGET): boolean {
  return taps >= target;
}
