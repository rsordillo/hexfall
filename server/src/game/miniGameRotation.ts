import type { MiniGameKind } from '../../../shared/types.ts';

export const ALL_MINI_GAME_KINDS: MiniGameKind[] = [
  'precision',
  'trivia',
  'blind',
  'reaction',
  'estimate',
  'memory',
  'math',
  'higher_lower',
  'tic_tac_toe',
  'split_or_steal',
  'connect_four',
  'rps',
];

export const DUEL_MINI_GAME_KINDS: MiniGameKind[] = [...ALL_MINI_GAME_KINDS];

export const FFA_MINI_GAME_KINDS: MiniGameKind[] = ALL_MINI_GAME_KINDS.filter(
  (kind) =>
    kind !== 'reaction' &&
    kind !== 'tic_tac_toe' &&
    kind !== 'split_or_steal' &&
    kind !== 'connect_four' &&
    kind !== 'rps',
);

export const SOLO_MINI_GAME_KINDS: MiniGameKind[] = [
  'precision',
  'trivia',
  'estimate',
  'memory',
  'math',
  'higher_lower',
  'blind',
];

export function pickRotatingKind(
  rng: { pick<T>(items: T[]): T },
  pool: MiniGameKind[],
  recent: MiniGameKind[],
): MiniGameKind {
  const last = recent[recent.length - 1];
  const notLast = pool.filter((kind) => kind !== last);
  const unusedRecently = notLast.filter((kind) => !recent.includes(kind));
  const candidates = unusedRecently.length > 0 ? unusedRecently : notLast.length > 0 ? notLast : pool;
  return rng.pick(candidates);
}

export function rememberMiniGameKind(recent: MiniGameKind[], kind: MiniGameKind, poolSize: number): MiniGameKind[] {
  const next = [...recent, kind];
  const keep = Math.max(1, poolSize - 1);
  return next.length > keep ? next.slice(next.length - keep) : next;
}
