import { GAME_TITLES } from './gameRules.ts';
import type { MiniGameKind } from './types.ts';

export type MiniGameCatalogMode = 'Duel' | 'Brawl' | 'Solo';

export interface MiniGameCatalogEntry {
  kind: MiniGameKind;
  title: string;
  description: string;
  modes: MiniGameCatalogMode[];
}

/**
 * Player-facing catalog for every MiniGameKind.
 * Register a new mini-game here in one place: title, 1-line description, and pools.
 */
export const MINI_GAME_CATALOG: Record<MiniGameKind, MiniGameCatalogEntry> = {
  tic_tac_toe: {
    kind: 'tic_tac_toe',
    title: 'Tic-Tac-Toe',
    description: 'Get three marks in a row to win.',
    modes: ['Duel', 'Solo'],
  },
  connect_four: {
    kind: 'connect_four',
    title: GAME_TITLES.connect_four,
    description: 'Drop discs and get four in a row.',
    modes: ['Duel', 'Solo'],
  },
  guess_nearest: {
    kind: 'guess_nearest',
    title: 'Guess the Nearest',
    description: 'Closest number guess wins.',
    modes: ['Duel', 'Brawl', 'Solo'],
  },
  card_higher_lower: {
    kind: 'card_higher_lower',
    title: 'Higher or Lower',
    description: 'Call the next card higher or lower.',
    modes: ['Duel', 'Brawl', 'Solo'],
  },
  split_or_steal: {
    kind: 'split_or_steal',
    title: GAME_TITLES.split_or_steal,
    description: 'Trust shares the pot. Trick beats Trust.',
    modes: ['Duel'],
  },
  rps: {
    kind: 'rps',
    title: 'Rock Paper Scissors',
    description: 'Throw rock, paper, or scissors. First to two wins.',
    modes: ['Duel'],
  },
  memory: {
    kind: 'memory',
    title: 'Memory Flash',
    description: 'Repeat the flashed pattern in order.',
    modes: ['Duel', 'Brawl'],
  },
  precision: {
    kind: 'precision',
    title: 'Precision Stop',
    description: 'Stop the marker in the gold zone.',
    modes: ['Duel', 'Brawl', 'Solo'],
  },
  blind: {
    kind: 'blind',
    title: 'Blind Clock',
    description: 'Count to 7 seconds, then tap Stop.',
    modes: ['Duel', 'Brawl', 'Solo'],
  },
  reaction: {
    kind: 'reaction',
    title: 'Reaction',
    description: 'Wait for green, then tap as fast as you can.',
    modes: ['Duel', 'Brawl'],
  },
  hot_potato: {
    kind: 'hot_potato',
    title: 'Hot Potato',
    description: 'Pass the bomb before it blows.',
    modes: ['Duel', 'Brawl'],
  },
  hex_tap: {
    kind: 'hex_tap',
    title: 'Hex Tap',
    description: 'Tap gold hexes and skip the bombs.',
    modes: ['Duel', 'Brawl', 'Solo'],
  },
  quick_draw: {
    kind: 'quick_draw',
    title: 'Quick Draw',
    description: 'Wait, then tap as fast as you can.',
    modes: ['Duel', 'Brawl', 'Solo'],
  },
  speed_tap: {
    kind: 'speed_tap',
    title: 'Speed Tap',
    description: 'Most taps wins. Fewest taps loses.',
    modes: ['Duel', 'Brawl'],
  },
  trivia: {
    kind: 'trivia',
    title: 'Trivia',
    description: 'Pick the right answer before the timer runs out.',
    modes: ['Duel', 'Brawl', 'Solo'],
  },
  cut_the_wire: {
    kind: 'cut_the_wire',
    title: 'Cut the Wire',
    description: 'Cut wires. The live wire blows the bomb.',
    modes: ['Brawl'],
  },
  hex_snipe: {
    kind: 'hex_snipe',
    title: 'Hex Snipe',
    description: 'Hide tokens, fire shots, most hits wins.',
    modes: ['Duel'],
  },
  wordle: {
    kind: 'wordle',
    title: GAME_TITLES.wordle,
    description: 'Guess the 4-letter word in six tries.',
    modes: ['Duel', 'Brawl'],
  },
  pointless: {
    kind: 'pointless',
    title: GAME_TITLES.pointless,
    description: 'Name an obscure answer. Lowest score wins.',
    modes: ['Duel', 'Brawl'],
  },
  estimate: {
    kind: 'estimate',
    title: 'Estimate',
    description: 'Guess the hidden number as closely as you can.',
    modes: [],
  },
  math: {
    kind: 'math',
    title: 'Quick Math Sprint',
    description: 'Solve each problem and tap the right answer.',
    modes: [],
  },
  higher_lower: {
    kind: 'higher_lower',
    title: 'Higher or Lower Quiz',
    description: 'Tap the side that is higher or lower, as asked.',
    modes: [],
  },
};

/** Live duel pool without optional Trivia. Keep this list as the rotation source of truth. */
export const DUEL_MINI_GAME_KINDS: MiniGameKind[] = [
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
  'guess_nearest',
  'hex_snipe',
  'wordle',
  'pointless',
];

export const ALL_MINI_GAME_KINDS: MiniGameKind[] = [...DUEL_MINI_GAME_KINDS];

/** Live brawl pool without optional Trivia. */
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
  'guess_nearest',
  'cut_the_wire',
  'wordle',
  'pointless',
];

export const SOLO_MINI_GAME_KINDS: MiniGameKind[] = [
  'tic_tac_toe',
  'connect_four',
  'precision',
  'card_higher_lower',
  'hex_tap',
  'quick_draw',
  'blind',
  'guess_nearest',
];

/** Games the host can toggle. Trivia stays synced with the lobby Trivia setting. */
export const HOST_MINI_GAME_KINDS: MiniGameKind[] = [
  'tic_tac_toe',
  'connect_four',
  'guess_nearest',
  'card_higher_lower',
  'split_or_steal',
  'rps',
  'memory',
  'precision',
  'blind',
  'reaction',
  'hot_potato',
  'hex_tap',
  'quick_draw',
  'speed_tap',
  'cut_the_wire',
  'hex_snipe',
  'wordle',
  'pointless',
  'trivia',
];

export const MINI_GAME_KIND_SET: ReadonlySet<string> = new Set(Object.keys(MINI_GAME_CATALOG));

export function isMiniGameKind(value: unknown): value is MiniGameKind {
  return typeof value === 'string' && MINI_GAME_KIND_SET.has(value);
}

export function miniGameCatalogEntry(kind: MiniGameKind): MiniGameCatalogEntry {
  return MINI_GAME_CATALOG[kind];
}

export function hostMiniGameCatalog(): MiniGameCatalogEntry[] {
  return HOST_MINI_GAME_KINDS.map((kind) => MINI_GAME_CATALOG[kind]);
}

export function sanitizeDisabledMiniGames(value: unknown): MiniGameKind[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<MiniGameKind>();
  const next: MiniGameKind[] = [];
  for (const item of value) {
    if (!isMiniGameKind(item) || seen.has(item)) continue;
    seen.add(item);
    next.push(item);
  }
  return next;
}

export function isMiniGameEnabled(
  kind: MiniGameKind,
  disabledMiniGames: readonly MiniGameKind[],
  includeTrivia: boolean,
): boolean {
  if (kind === 'trivia') return includeTrivia && !disabledMiniGames.includes('trivia');
  return !disabledMiniGames.includes(kind);
}

export function enabledHostMiniGameCount(
  disabledMiniGames: readonly MiniGameKind[],
  includeTrivia: boolean,
): number {
  return HOST_MINI_GAME_KINDS.filter((kind) => isMiniGameEnabled(kind, disabledMiniGames, includeTrivia)).length;
}

export function filterDisabledMiniGames(
  pool: readonly MiniGameKind[],
  disabledMiniGames: readonly MiniGameKind[] = [],
): MiniGameKind[] {
  if (disabledMiniGames.length === 0) return [...pool];
  const blocked = new Set(disabledMiniGames);
  const filtered = pool.filter((kind) => !blocked.has(kind));
  return filtered.length > 0 ? filtered : [...pool];
}

export function enabledKindsInPool(
  pool: readonly MiniGameKind[],
  disabledMiniGames: readonly MiniGameKind[] = [],
): MiniGameKind[] {
  if (disabledMiniGames.length === 0) return [...pool];
  const blocked = new Set(disabledMiniGames);
  return pool.filter((kind) => !blocked.has(kind));
}

export const LAST_POOL_GAME_HINT = 'Keep at least one Duel game and one Brawl game on.';

export function canDisableMiniGame(
  kind: MiniGameKind,
  disabledMiniGames: readonly MiniGameKind[],
  duelPool: readonly MiniGameKind[],
  brawlPool: readonly MiniGameKind[],
): boolean {
  if (disabledMiniGames.includes(kind)) return true;
  const nextDisabled = [...disabledMiniGames, kind];
  return enabledKindsInPool(duelPool, nextDisabled).length >= 1
    && enabledKindsInPool(brawlPool, nextDisabled).length >= 1;
}
