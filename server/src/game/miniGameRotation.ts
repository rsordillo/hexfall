import type { MiniGameKind } from '../../../shared/types.ts';
import type { Rng } from './rng.ts';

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
  'hex_tap',
  'quick_draw',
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
  'hex_tap',
];

export const QUIZ_MINI_GAME_KINDS: MiniGameKind[] = ['trivia', 'estimate', 'math'];

export function isQuizMiniGame(kind: MiniGameKind): boolean {
  return QUIZ_MINI_GAME_KINDS.includes(kind);
}

export const QUIZ_PICK_SHARE = 0.27;

export function pickWeightedKind(rng: Pick<Rng, 'pick' | 'next'>, candidates: MiniGameKind[]): MiniGameKind {
  const quiz = candidates.filter(isQuizMiniGame);
  const playable = candidates.filter((kind) => !isQuizMiniGame(kind));
  if (quiz.length > 0 && playable.length > 0) {
    return rng.next() < QUIZ_PICK_SHARE ? rng.pick(quiz) : rng.pick(playable);
  }
  return rng.pick(candidates);
}

export function pickRotatingKind(
  rng: Pick<Rng, 'pick' | 'next'>,
  pool: MiniGameKind[],
  recent: MiniGameKind[],
): MiniGameKind {
  const last = recent[recent.length - 1];
  const notLast = pool.filter((kind) => kind !== last);
  const unusedRecently = notLast.filter((kind) => !recent.includes(kind));
  const candidates = unusedRecently.length > 0 ? unusedRecently : notLast.length > 0 ? notLast : pool;
  return pickWeightedKind(rng, candidates);
}

export function rememberMiniGameKind(recent: MiniGameKind[], kind: MiniGameKind, poolSize: number): MiniGameKind[] {
  const next = [...recent, kind];
  const keep = Math.min(3, Math.max(1, poolSize - 1));
  return next.length > keep ? next.slice(next.length - keep) : next;
}

export function quizShare(kinds: MiniGameKind[]): number {
  if (kinds.length === 0) return 0;
  return kinds.filter(isQuizMiniGame).length / kinds.length;
}
