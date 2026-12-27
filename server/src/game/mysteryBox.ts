import type { ResourceKind } from '../../../shared/types.ts';
import { QUICK_DRAW_SOLO_TARGET } from './quickDraw.ts';

export const MYSTERY_COMPUTER_ID = 'computer';
export const MYSTERY_CARD_STREAK = 3;
export const MYSTERY_QUICK_DRAW_TAPS = QUICK_DRAW_SOLO_TARGET;
export const MYSTERY_BLIND_WINDOW_MS = 800;
export const MYSTERY_PRECISION_PASS = 760;

export function rewardLabel(kind: ResourceKind | null): string {
  if (kind === 'wood') return 'Wood';
  if (kind === 'food') return 'Food';
  if (kind === 'iron') return 'Iron';
  return 'a bonus resource';
}
