import type { Rng } from './rng.ts';

export const CARD_HL_FLIPS = 5;
export const CARD_HL_FLIP_MS = 4_500;
export const CARD_HL_REVEAL_MS = 1_200;
export const CARD_HL_DURATION_MS = CARD_HL_FLIPS * (CARD_HL_FLIP_MS + CARD_HL_REVEAL_MS);
export const CARD_HL_TURN_MS = CARD_HL_FLIP_MS;

export type CardSuit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type CardRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;
export type CardGuess = 'higher' | 'lower';
export type CardFlipResult = 'win' | 'lose' | 'push' | 'miss';

export interface PlayingCard {
  rank: CardRank;
  suit: CardSuit;
}

export const CARD_SUITS: CardSuit[] = ['hearts', 'diamonds', 'clubs', 'spades'];
export const CARD_RANKS: CardRank[] = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];

export const RANK_LABEL: Record<CardRank, string> = {
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export const SUIT_SYMBOL: Record<CardSuit, string> = {
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
  spades: '♠',
};

export function cardLabel(card: PlayingCard): string {
  return `${RANK_LABEL[card.rank]}${SUIT_SYMBOL[card.suit]}`;
}

export function publicCard(card: PlayingCard): { rank: number; suit: string; label: string } {
  return { rank: card.rank, suit: card.suit, label: cardLabel(card) };
}

export function buildDeck(): PlayingCard[] {
  const deck: PlayingCard[] = [];
  for (const suit of CARD_SUITS) {
    for (const rank of CARD_RANKS) deck.push({ rank, suit });
  }
  return deck;
}

export function shuffleDeck(rng: Rng): PlayingCard[] {
  return rng.shuffle(buildDeck());
}

export function compareGuess(face: PlayingCard, next: PlayingCard, guess: CardGuess): 'win' | 'lose' | 'push' {
  if (next.rank === face.rank) return 'push';
  const higher = next.rank > face.rank;
  if (guess === 'higher') return higher ? 'win' : 'lose';
  return higher ? 'lose' : 'win';
}

export function cardFlipScore(result: CardFlipResult): number {
  return result === 'win' || result === 'push' ? 1 : 0;
}

export function botCardGuess(rng: Pick<Rng, 'next'>, face: PlayingCard): CardGuess {
  const preferHigher = face.rank <= 7 ? rng.next() < 0.82 : face.rank >= 10 ? rng.next() < 0.18 : rng.next() < 0.5;
  const sensible: CardGuess = preferHigher ? 'higher' : 'lower';
  if (rng.next() < 0.16) return sensible === 'higher' ? 'lower' : 'higher';
  return sensible;
}

export function botCardDelayMs(rng: Pick<Rng, 'int'>): number {
  return 700 + rng.int(1_400);
}

export function cardHigherLowerResultScore(points: number, answerMs: number): number {
  return points * 1_000_000 - answerMs;
}
