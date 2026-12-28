export const WORDLE_MS = 60_000;
export const WORDLE_REVEAL_MS = 3_200;
export const WORDLE_LENGTH = 4;
export const WORDLE_MAX_GUESSES = 6;

export type WordleTile = 'green' | 'yellow' | 'gray';

export function normalizeWordleGuess(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const guess = value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(guess)) return null;
  return guess;
}

/** Standard Wordle scoring with duplicate-letter accuracy. */
export function evaluateWordleGuess(guess: string, secret: string): WordleTile[] {
  const tiles: WordleTile[] = Array.from({ length: WORDLE_LENGTH }, () => 'gray');
  const remaining: Record<string, number> = {};
  for (let i = 0; i < WORDLE_LENGTH; i++) {
    const secretLetter = secret[i]!;
    if (guess[i] === secretLetter) {
      tiles[i] = 'green';
    } else {
      remaining[secretLetter] = (remaining[secretLetter] ?? 0) + 1;
    }
  }
  for (let i = 0; i < WORDLE_LENGTH; i++) {
    if (tiles[i] === 'green') continue;
    const letter = guess[i]!;
    if ((remaining[letter] ?? 0) > 0) {
      tiles[i] = 'yellow';
      remaining[letter] = (remaining[letter] ?? 0) - 1;
    }
  }
  return tiles;
}

export function wordleGuessProgress(tiles: WordleTile[]): number {
  const greens = tiles.filter((tile) => tile === 'green').length;
  const yellows = tiles.filter((tile) => tile === 'yellow').length;
  return greens * 10 + yellows;
}

export function wordleBestProgress(guesses: { tiles: WordleTile[]; at: number }[]): { progress: number; at: number } {
  let progress = 0;
  let at = Number.POSITIVE_INFINITY;
  for (const guess of guesses) {
    const next = wordleGuessProgress(guess.tiles);
    if (next > progress || (next === progress && guess.at < at)) {
      progress = next;
      at = guess.at;
    }
  }
  return { progress, at: Number.isFinite(at) ? at : Number.POSITIVE_INFINITY };
}

export function wordleKeyboardState(guesses: { word: string; tiles: WordleTile[] }[]): Record<string, WordleTile> {
  const rank: Record<WordleTile, number> = { gray: 1, yellow: 2, green: 3 };
  const keys: Record<string, WordleTile> = {};
  for (const guess of guesses) {
    for (let i = 0; i < guess.word.length; i++) {
      const letter = guess.word[i]!;
      const tile = guess.tiles[i]!;
      const current = keys[letter];
      if (!current || rank[tile] > rank[current]) keys[letter] = tile;
    }
  }
  return keys;
}

export const WORDLE_KEYBOARD_ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', 'BACK'],
] as const;
