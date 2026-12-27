/** Whole-millisecond helpers so scores never leak floating-point noise. */

export function roundMs(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value);
}

export function formatMs(value: number): string {
  return `${roundMs(value)} ms`;
}

export function reactionMsFromScore(score: number, baseline = 10_000): number {
  return roundMs(baseline - score);
}
