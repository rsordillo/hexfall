import type { Rng } from './rng.ts';

export const CARD_HL_TURN_MS = 18_000;

export type CardSuit = 'hearts' | 'diamonds' | 'clubs' | 'spades';
export type CardRank = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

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

export function compareGuess(face: PlayingCard, next: PlayingCard, guess: 'higher' | 'lower'): 'win' | 'lose' | 'push' {
  if (next.rank === face.rank) return 'push';
  const higher = next.rank > face.rank;
  if (guess === 'higher') return higher ? 'win' : 'lose';
  return higher ? 'lose' : 'win';
}
