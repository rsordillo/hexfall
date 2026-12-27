export { SPEED_TAP_MS } from '../../../shared/gameRules.ts';

export function speedTapScore(taps: number): number {
  return Math.max(0, Math.floor(taps));
}
