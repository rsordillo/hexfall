import {
  WORDLE_MAX_GUESSES,
  evaluateWordleGuess,
  normalizeWordleGuess,
  wordleBestProgress,
  type WordleTile,
} from '../../../shared/wordle.ts';
import { pickWordleSecret, wordleBankWords } from './wordleBank.ts';
import type { Rng } from './rng.ts';

export { WORDLE_MAX_GUESSES, evaluateWordleGuess, normalizeWordleGuess, wordleBestProgress };

export interface WordleGuessRecord {
  word: string;
  tiles: WordleTile[];
  at: number;
}

export function createWordleSecret(rng: Rng, used: string[] = []): string {
  return pickWordleSecret((items) => rng.pick(items), used);
}

export function applyWordleGuess(secret: string, raw: unknown, at: number): WordleGuessRecord | null {
  const word = normalizeWordleGuess(raw);
  if (!word) return null;
  return { word, tiles: evaluateWordleGuess(word, secret), at };
}

export function wordleSolved(guesses: WordleGuessRecord[]): boolean {
  return guesses.some((guess) => guess.tiles.every((tile) => tile === 'green'));
}

export function compareWordleProgress(
  a: { solved: boolean; guesses: WordleGuessRecord[] },
  b: { solved: boolean; guesses: WordleGuessRecord[] },
): number {
  if (a.solved !== b.solved) return a.solved ? -1 : 1;
  const aBest = wordleBestProgress(a.guesses);
  const bBest = wordleBestProgress(b.guesses);
  if (aBest.progress !== bBest.progress) return bBest.progress - aBest.progress;
  if (aBest.at === bBest.at) return 0;
  return aBest.at - bBest.at;
}

export function pickBotWordleGuess(rng: Rng, used: string[]): string {
  const bank = wordleBankWords().filter((word) => !used.includes(word));
  if (bank.length > 0) return rng.pick(bank);
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let guess = '';
  for (let i = 0; i < 4; i++) guess += letters[rng.int(26)];
  return guess;
}
