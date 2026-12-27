export type RpsThrow = 'rock' | 'paper' | 'scissors';

export const RPS_THROW_MS = 12_000;
export const RPS_WIN_TARGET = 2;
export const RPS_MAX_ROUNDS = 5;

export const RPS_THROWS: RpsThrow[] = ['rock', 'paper', 'scissors'];

export function isRpsThrow(value: unknown): value is RpsThrow {
  return value === 'rock' || value === 'paper' || value === 'scissors';
}

export function rpsRoundWinner(a: RpsThrow, b: RpsThrow): 0 | 1 | null {
  if (a === b) return null;
  if (
    (a === 'rock' && b === 'scissors') ||
    (a === 'paper' && b === 'rock') ||
    (a === 'scissors' && b === 'paper')
  ) {
    return 0;
  }
  return 1;
}

export function rpsMatchOver(scoreA: number, scoreB: number, roundsPlayed: number): boolean {
  return scoreA >= RPS_WIN_TARGET || scoreB >= RPS_WIN_TARGET || roundsPlayed >= RPS_MAX_ROUNDS;
}

export function rpsMatchWinner(scoreA: number, scoreB: number): 0 | 1 | null {
  if (scoreA === scoreB) return null;
  return scoreA > scoreB ? 0 : 1;
}
