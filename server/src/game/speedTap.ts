export const SPEED_TAP_MS = 8_000;

export function speedTapScore(taps: number): number {
  return Math.max(0, Math.floor(taps));
}
