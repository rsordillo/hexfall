export type SplitOrStealChoice = 'split' | 'steal';

export const SPLIT_OR_STEAL_MS = 10_000;

export function isSplitOrStealChoice(value: unknown): value is SplitOrStealChoice {
  return value === 'split' || value === 'steal';
}

export interface SplitOrStealOutcome {
  draw: boolean;
  bothLose: boolean;
  winnerIndex: 0 | 1 | null;
  loserIndexes: Array<0 | 1>;
}

export function resolveSplitOrSteal(a: SplitOrStealChoice, b: SplitOrStealChoice): SplitOrStealOutcome {
  if (a === 'split' && b === 'split') {
    return { draw: true, bothLose: false, winnerIndex: null, loserIndexes: [] };
  }
  if (a === 'steal' && b === 'steal') {
    return { draw: false, bothLose: true, winnerIndex: null, loserIndexes: [0, 1] };
  }
  if (a === 'steal') {
    return { draw: false, bothLose: false, winnerIndex: 0, loserIndexes: [1] };
  }
  return { draw: false, bothLose: false, winnerIndex: 1, loserIndexes: [0] };
}
