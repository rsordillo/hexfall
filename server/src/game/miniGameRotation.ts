import type { MiniGameKind } from '../../../shared/types.ts';
import type { Rng } from './rng.ts';

export const QUIZ_MINI_GAME_KINDS: MiniGameKind[] = ['trivia', 'estimate', 'math', 'higher_lower'];

export const ALL_MINI_GAME_KINDS: MiniGameKind[] = [
  'precision',
  'blind',
  'reaction',
  'memory',
  'tic_tac_toe',
  'split_or_steal',
  'connect_four',
  'rps',
  'hex_tap',
  'quick_draw',
  'hot_potato',
  'speed_tap',
  'card_higher_lower',
];

export const DUEL_MINI_GAME_KINDS: MiniGameKind[] = [...ALL_MINI_GAME_KINDS];

export const BRAWL_MINI_GAME_KINDS: MiniGameKind[] = [
  'hot_potato',
  'speed_tap',
  'card_higher_lower',
  'hex_tap',
  'quick_draw',
  'blind',
  'precision',
  'reaction',
  'memory',
];

/** @deprecated Use BRAWL_MINI_GAME_KINDS. Kept so older imports still resolve. */
export const FFA_MINI_GAME_KINDS: MiniGameKind[] = BRAWL_MINI_GAME_KINDS;

export const SOLO_MINI_GAME_KINDS: MiniGameKind[] = [
  'tic_tac_toe',
  'connect_four',
  'precision',
  'card_higher_lower',
  'hex_tap',
  'quick_draw',
  'blind',
];

export function withOptionalTrivia(pool: MiniGameKind[], includeTrivia: boolean): MiniGameKind[] {
  if (!includeTrivia || pool.includes('trivia')) return pool;
  return [...pool, 'trivia'];
}

export function soloMiniGameKinds(includeTrivia = false): MiniGameKind[] {
  return withOptionalTrivia(SOLO_MINI_GAME_KINDS, includeTrivia);
}

export function duelMiniGameKinds(includeTrivia = false): MiniGameKind[] {
  return withOptionalTrivia(DUEL_MINI_GAME_KINDS, includeTrivia);
}

export function brawlMiniGameKinds(includeTrivia = false): MiniGameKind[] {
  return withOptionalTrivia(BRAWL_MINI_GAME_KINDS, includeTrivia);
}

export function isQuizMiniGame(kind: MiniGameKind): boolean {
  return QUIZ_MINI_GAME_KINDS.includes(kind);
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
  return rng.pick(candidates);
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
