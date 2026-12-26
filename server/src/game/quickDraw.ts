export const QUICK_DRAW_MIN_DELAY_MS = 1600;
export const QUICK_DRAW_MAX_DELAY_MS = 4200;
export const QUICK_DRAW_TAP_WINDOW_MS = 2200;
export const QUICK_DRAW_DUEL_ROUNDS = 3;
export const QUICK_DRAW_DUEL_WINS = 2;

export function quickDrawDelayMs(rng: { int(maxExclusive: number): number }): number {
  return QUICK_DRAW_MIN_DELAY_MS + rng.int(QUICK_DRAW_MAX_DELAY_MS - QUICK_DRAW_MIN_DELAY_MS + 1);
}

export function quickDrawRoundWinner(
  times: Record<string, number | null>,
  fouls: Record<string, boolean>,
  playerIds: string[],
): string | null {
  const valid = playerIds
    .filter((id) => !fouls[id] && typeof times[id] === 'number')
    .sort((a, b) => (times[a] ?? 99999) - (times[b] ?? 99999));
  if (valid.length === 0) return null;
  if (valid.length > 1 && times[valid[0]!] === times[valid[1]!]) return null;
  return valid[0]!;
}

export function quickDrawMatchOver(scores: Record<string, number>, playerIds: string[], roundsPlayed: number, maxRounds: number): boolean {
  if (playerIds.some((id) => (scores[id] ?? 0) >= QUICK_DRAW_DUEL_WINS) && maxRounds > 1) return true;
  return roundsPlayed >= maxRounds;
}

export function quickDrawMatchWinner(scores: Record<string, number>, playerIds: string[]): string | null {
  const ranked = [...playerIds].sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
  if ((scores[ranked[0]!] ?? 0) === (scores[ranked[1]!] ?? 0)) return null;
  return ranked[0] ?? null;
}
