import {
  ALL_MINI_GAME_KINDS as CATALOG_ALL_MINI_GAME_KINDS,
  BRAWL_MINI_GAME_KINDS as CATALOG_BRAWL_MINI_GAME_KINDS,
  DUEL_MINI_GAME_KINDS as CATALOG_DUEL_MINI_GAME_KINDS,
  filterDisabledMiniGames,
  SOLO_MINI_GAME_KINDS as CATALOG_SOLO_MINI_GAME_KINDS,
} from '../../../shared/miniGameCatalog.ts';
import type { MiniGameKind } from '../../../shared/types.ts';
import type { Rng } from './rng.ts';

export const QUIZ_MINI_GAME_KINDS: MiniGameKind[] = ['trivia', 'estimate', 'math', 'higher_lower'];

export const TAP_MINI_GAME_KINDS: MiniGameKind[] = [
  'hex_tap',
  'quick_draw',
  'speed_tap',
  'reaction',
  'hot_potato',
];

export const ALL_MINI_GAME_KINDS: MiniGameKind[] = [...CATALOG_ALL_MINI_GAME_KINDS];

export const DUEL_MINI_GAME_KINDS: MiniGameKind[] = [...CATALOG_DUEL_MINI_GAME_KINDS];

export const BRAWL_MINI_GAME_KINDS: MiniGameKind[] = [...CATALOG_BRAWL_MINI_GAME_KINDS];

/** @deprecated Use BRAWL_MINI_GAME_KINDS. Kept so older imports still resolve. */
export const FFA_MINI_GAME_KINDS: MiniGameKind[] = BRAWL_MINI_GAME_KINDS;

export const SOLO_MINI_GAME_KINDS: MiniGameKind[] = [...CATALOG_SOLO_MINI_GAME_KINDS];

export type MiniGamePoolMode = 'solo' | 'duel' | 'brawl';

const SOLO_WEIGHTS: Partial<Record<MiniGameKind, number>> = {
  tic_tac_toe: 2.4,
  connect_four: 2.4,
  guess_nearest: 2.2,
  card_higher_lower: 1.4,
  precision: 1.1,
  blind: 1.1,
  hex_tap: 0.6,
  quick_draw: 0.6,
  trivia: 1.2,
};

const DUEL_WEIGHTS: Partial<Record<MiniGameKind, number>> = {
  tic_tac_toe: 3.4,
  connect_four: 3.4,
  guess_nearest: 2.8,
  card_higher_lower: 2.6,
  split_or_steal: 1.6,
  rps: 1.6,
  memory: 1.4,
  precision: 1.0,
  blind: 1.0,
  reaction: 0.7,
  hot_potato: 0.6,
  hex_tap: 0.55,
  quick_draw: 0.55,
  speed_tap: 0.5,
  trivia: 1.3,
};

const BRAWL_WEIGHTS: Partial<Record<MiniGameKind, number>> = {
  guess_nearest: 3.0,
  card_higher_lower: 2.8,
  memory: 1.6,
  precision: 1.1,
  blind: 1.1,
  reaction: 0.7,
  hot_potato: 0.65,
  hex_tap: 0.55,
  quick_draw: 0.55,
  speed_tap: 0.5,
  trivia: 1.3,
};

export function withOptionalTrivia(pool: MiniGameKind[], includeTrivia: boolean): MiniGameKind[] {
  if (!includeTrivia || pool.includes('trivia')) return pool;
  return [...pool, 'trivia'];
}

export function soloMiniGameKinds(includeTrivia = false, disabledMiniGames: readonly MiniGameKind[] = []): MiniGameKind[] {
  return filterDisabledMiniGames(withOptionalTrivia(SOLO_MINI_GAME_KINDS, includeTrivia), disabledMiniGames);
}

export function duelMiniGameKinds(includeTrivia = false, disabledMiniGames: readonly MiniGameKind[] = []): MiniGameKind[] {
  return filterDisabledMiniGames(withOptionalTrivia(DUEL_MINI_GAME_KINDS, includeTrivia), disabledMiniGames);
}

export function brawlMiniGameKinds(includeTrivia = false, disabledMiniGames: readonly MiniGameKind[] = []): MiniGameKind[] {
  return filterDisabledMiniGames(withOptionalTrivia(BRAWL_MINI_GAME_KINDS, includeTrivia), disabledMiniGames);
}

export function unfilteredSoloMiniGameKinds(includeTrivia = false): MiniGameKind[] {
  return withOptionalTrivia(SOLO_MINI_GAME_KINDS, includeTrivia);
}

export function unfilteredDuelMiniGameKinds(includeTrivia = false): MiniGameKind[] {
  return withOptionalTrivia(DUEL_MINI_GAME_KINDS, includeTrivia);
}

export function unfilteredBrawlMiniGameKinds(includeTrivia = false): MiniGameKind[] {
  return withOptionalTrivia(BRAWL_MINI_GAME_KINDS, includeTrivia);
}

export function isQuizMiniGame(kind: MiniGameKind): boolean {
  return QUIZ_MINI_GAME_KINDS.includes(kind);
}

export function isTapMiniGame(kind: MiniGameKind): boolean {
  return TAP_MINI_GAME_KINDS.includes(kind);
}

export function miniGameWeight(kind: MiniGameKind, mode: MiniGamePoolMode): number {
  const table = mode === 'solo' ? SOLO_WEIGHTS : mode === 'brawl' ? BRAWL_WEIGHTS : DUEL_WEIGHTS;
  return table[kind] ?? 1;
}

export function miniGameWeightsFor(mode: MiniGamePoolMode): Partial<Record<MiniGameKind, number>> {
  if (mode === 'solo') return { ...SOLO_WEIGHTS };
  if (mode === 'brawl') return { ...BRAWL_WEIGHTS };
  return { ...DUEL_WEIGHTS };
}

function pickWeighted(
  rng: Pick<Rng, 'next'>,
  items: MiniGameKind[],
  weights: Partial<Record<MiniGameKind, number>> | undefined,
): MiniGameKind {
  if (!weights) {
    return items[Math.floor(rng.next() * items.length)]!;
  }
  const total = items.reduce((sum, kind) => sum + Math.max(0, weights[kind] ?? 1), 0);
  if (total <= 0) return items[Math.floor(rng.next() * items.length)]!;
  let roll = rng.next() * total;
  for (const kind of items) {
    roll -= Math.max(0, weights[kind] ?? 1);
    if (roll <= 0) return kind;
  }
  return items[items.length - 1]!;
}

export function pickRotatingKind(
  rng: Pick<Rng, 'pick' | 'next'>,
  pool: MiniGameKind[],
  recent: MiniGameKind[],
  weights?: Partial<Record<MiniGameKind, number>>,
): MiniGameKind {
  const last = recent[recent.length - 1];
  const notLast = pool.filter((kind) => kind !== last);
  const unusedRecently = notLast.filter((kind) => !recent.includes(kind));
  let candidates = unusedRecently.length > 0 ? unusedRecently : notLast.length > 0 ? notLast : pool;
  if (last && isTapMiniGame(last)) {
    const withoutTap = candidates.filter((kind) => !isTapMiniGame(kind));
    if (withoutTap.length > 0) candidates = withoutTap;
  }
  return pickWeighted(rng, candidates, weights);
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

export function tapShare(kinds: MiniGameKind[]): number {
  if (kinds.length === 0) return 0;
  return kinds.filter(isTapMiniGame).length / kinds.length;
}
