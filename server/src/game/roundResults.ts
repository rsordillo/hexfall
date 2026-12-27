import { formatMs, reactionMsFromScore, roundMs } from '../../../shared/ms.ts';
import type { ContestResult } from '../../../shared/types.ts';
import type { MiniGameSession } from './stateMachine.ts';

const seconds = (ms: number) => `${Number((roundMs(ms) / 1000).toFixed(3))} s`;
const amount = (value: number) => Number(value.toFixed(3)).toString();

export function contestAnswers(game: MiniGameSession): ContestResult['answers'] {
  if (game.kind === 'trivia') {
    return game.triviaQuestions.map((q) => ({ prompt: q.prompt, answer: q.options[q.answer]! }));
  }
  if (game.kind === 'estimate' && game.estimate) {
    const { prompt, answer, unit } = game.estimate;
    return [{ prompt, answer: `${answer} ${unit}` }];
  }
  return [];
}

export function contestScore(game: MiniGameSession, id: string, edge: boolean): string | null {
  const score = game.results[id];
  if (score === undefined) return null;
  const correct = (count: number, total: number, elapsed: number) => `${count}/${total} correct · ${seconds(elapsed)}`;
  switch (game.kind) {
    case 'trivia':
      return correct(game.triviaCorrect[id] ?? 0, game.triviaQuestions.length, game.triviaElapsed[id] ?? 0)
        + ((game.triviaProgress[id] ?? 0) < game.triviaQuestions.length ? ' · Timed out' : '');
    case 'math':
      return correct(game.mathCorrect[id] ?? 0, game.mathQuestions.length, game.mathElapsed[id] ?? 0);
    case 'higher_lower':
      return correct(game.higherLowerCorrect[id] ?? 0, game.higherLowerQuestions.length, game.higherLowerElapsed[id] ?? 0);
    case 'memory':
      return correct(game.memoryCorrect[id] ?? 0, (game.memorySequences[id] ?? game.memorySequence).length, game.memoryElapsed[id] ?? 0);
    case 'estimate': {
      const guess = game.estimateGuesses[id];
      if (!game.estimate || guess === undefined) return null;
      const { answer, unit } = game.estimate;
      const scoredError = edge ? ` · scored ${amount((1_000_000 - score) / 1000)} ${unit} off` : '';
      return `${amount(guess)} ${unit} · ${amount(Math.abs(guess - answer))} ${unit} off${scoredError}`;
    }
    case 'precision':
      return `${amount(score / 10)}% accuracy`;
    case 'blind':
      return `${seconds(10000 - score)} off target`;
    case 'reaction':
      return score === -1 ? 'False start' : formatMs(reactionMsFromScore(score));
    case 'quick_draw': {
      const taps = game.quickDraw?.taps[id] ?? score;
      const penalties = game.quickDraw?.penalties[id] ?? 0;
      return penalties > 0 ? `${taps} taps · ${penalties}s penalty` : `${taps} taps`;
    }
    case 'hex_tap':
      return `${score} taps`;
    case 'speed_tap':
      return `${score} taps`;
    case 'hot_potato':
      return game.hotPotato?.loserId === id ? 'Held the bomb' : 'Safe';
    case 'card_higher_lower':
      return game.cardHigherLower?.loserId === id ? 'Wrong guess' : 'Safe';
    case 'tic_tac_toe':
      return game.ticTacToe?.draw ? 'Draw' : score > 0 ? 'Three in a row' : null;
    case 'connect_four':
      return game.connectFour?.draw ? 'Draw' : game.connectFour?.winnerId === id ? 'Four in a row' : null;
    case 'split_or_steal': {
      const choice = game.splitOrSteal?.choices[id];
      return choice ? (choice === 'split' ? 'Split' : 'Steal') : null;
    }
    case 'rps':
      return `${game.rps?.scores[id] ?? 0} round wins`;
  }
}
