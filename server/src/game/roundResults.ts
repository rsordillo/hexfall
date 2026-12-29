import { GAME_TITLES, trustOrTrickChoiceLabel } from '../../../shared/gameRules.ts';
import { formatMs, reactionMsFromScore, roundMs } from '../../../shared/ms.ts';
import type { ContestResult, MiniGameMode } from '../../../shared/types.ts';
import { HEX_TAP_SOLO_PASS } from './hexTap.ts';
import {
  MYSTERY_BLIND_WINDOW_MS,
  MYSTERY_PRECISION_PASS,
  MYSTERY_QUICK_DRAW_TAPS,
} from './mysteryBox.ts';
import type { MiniGameSession } from './stateMachine.ts';

const seconds = (ms: number) => `${Number((roundMs(ms) / 1000).toFixed(3))} s`;
const amount = (value: number) => Number(value.toFixed(3)).toString();

export function contestAnswers(game: MiniGameSession): ContestResult['answers'] {
  if (game.kind === 'trivia') {
    return game.triviaQuestions.map((q) => ({ prompt: q.prompt, answer: q.options[q.answer]! }));
  }
  if ((game.kind === 'estimate' || game.kind === 'guess_nearest') && (game.estimate || game.guessNearest)) {
    const question = game.guessNearest ?? game.estimate!;
    const { prompt, answer, unit } = question;
    return [{ prompt, answer: `${answer} ${unit}` }];
  }
  if (game.kind === 'pointless' && game.pointless) {
    const examples = game.pointless.category.answers
      .filter((answer) => answer.score === 0)
      .slice(0, 3)
      .map((answer) => answer.canonical);
    const played = game.playerIds
      .map((id) => game.pointless!.answers[id]?.display)
      .filter((value): value is string => Boolean(value));
    const answer = [
      played.length ? `Answers: ${played.join(', ')}` : null,
      examples.length ? `Obscure (0): ${examples.join(', ')}` : 'Lowest score wins',
    ].filter(Boolean).join(' · ');
    return [{ prompt: game.pointless.category.prompt, answer }];
  }
  if (game.kind === 'wordle' && game.wordle?.secret) {
    return [{ prompt: GAME_TITLES.wordle, answer: game.wordle.secret }];
  }
  if (game.kind === 'math') {
    return game.mathQuestions.map((question) => ({
      prompt: question.prompt,
      answer: question.options[question.answer] ?? '',
    }));
  }
  if (game.kind === 'higher_lower') {
    return game.higherLowerQuestions.map((question) => ({
      prompt: question.prompt,
      answer: question.answer === 'left' ? question.left : question.right,
    }));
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
    case 'estimate':
    case 'guess_nearest': {
      const guess = game.estimateGuesses[id];
      const question = game.guessNearest ?? game.estimate;
      if (!question || guess === undefined) return null;
      const { answer, unit } = question;
      const scoredError = edge ? ` · scored ${amount((1_000_000 - score) / 1000)} ${unit} off` : '';
      return `${amount(guess)} ${unit} · ${amount(Math.abs(guess - answer))} ${unit} off${scoredError}`;
    }
    case 'pointless': {
      const answer = game.pointless?.answers[id];
      if (!answer) return '100';
      return `${answer.display} · ${answer.score}`;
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
      return penalties > 0 ? `${taps} taps · ${penalties} early · +2s delay` : `${taps} taps`;
    }
    case 'hex_tap':
      return `${score} taps`;
    case 'speed_tap':
      return `${score} taps`;
    case 'hot_potato':
      return game.hotPotato?.loserId === id ? 'Held the bomb' : 'Safe';
    case 'card_higher_lower': {
      const points = game.cardHigherLower?.scores[id] ?? 0;
      const flips = game.cardHigherLower?.flipCount ?? 5;
      return `${points} / ${flips}`;
    }
    case 'tic_tac_toe':
      return game.ticTacToe?.draw ? 'Draw' : score > 0 ? 'Three in a row' : null;
    case 'connect_four':
      return game.connectFour?.draw ? 'Draw' : game.connectFour?.winnerId === id ? 'Four in a row' : null;
    case 'split_or_steal': {
      const choice = game.splitOrSteal?.choices[id];
      return choice ? trustOrTrickChoiceLabel(choice) : null;
    }
    case 'rps':
      return `${game.rps?.scores[id] ?? 0} round wins`;
    case 'cut_the_wire':
      return game.cutTheWire?.loserId === id ? 'Cut the live wire' : 'Safe';
    case 'hex_snipe':
      return `${game.hexSnipe?.hits[id] ?? 0} hits`;
    case 'wordle':
      return game.wordle?.solved[id] ? 'Solved' : `${game.wordle?.guesses[id]?.length ?? 0} guesses`;
    default:
      return null;
  }
}

export function contestRankLabel(
  rank: number | null,
  fieldSize: number,
  outcome: ContestResult['players'][number]['outcome'],
  mode: MiniGameMode,
): string {
  if (outcome === 'passed') return 'Cleared';
  if (outcome === 'failed') return 'Missed target';
  if (rank == null) return '-';
  if (mode === 'solo') return 'Cleared';
  if (fieldSize <= 1) return `#${rank}`;
  if (rank === 1) return fieldSize === 2 ? 'Winner' : `#1 of ${fieldSize}`;
  if (rank === fieldSize) return `Last · #${rank} of ${fieldSize}`;
  const suffix = rank === 2 ? '2nd' : rank === 3 ? '3rd' : `${rank}th`;
  return `${suffix} · #${rank} of ${fieldSize}`;
}

type Metric = { value: number; unit: string; higherBetter: boolean };

function contestMetric(game: MiniGameSession, id: string): Metric | null {
  const score = game.results[id];
  switch (game.kind) {
    case 'hex_tap':
      return { value: game.hexTap?.scores[id] ?? score ?? 0, unit: 'taps', higherBetter: true };
    case 'speed_tap':
    case 'quick_draw':
      return { value: game.kind === 'quick_draw' ? (game.quickDraw?.taps[id] ?? score ?? 0) : (score ?? 0), unit: 'taps', higherBetter: true };
    case 'reaction':
      if (score === -1 || score === undefined) return null;
      return { value: reactionMsFromScore(score), unit: 'ms', higherBetter: false };
    case 'precision':
      return { value: Math.round((score ?? 0) / 10), unit: 'pts', higherBetter: true };
    case 'blind':
      return { value: Math.max(0, 10000 - (score ?? 0)), unit: 'ms', higherBetter: false };
    case 'estimate':
    case 'guess_nearest': {
      const guess = game.estimateGuesses[id];
      const question = game.guessNearest ?? game.estimate;
      if (!question || guess === undefined) return null;
      return { value: Math.abs(guess - question.answer), unit: question.unit, higherBetter: false };
    }
    case 'pointless':
      return { value: game.pointless?.answers[id]?.score ?? 100, unit: 'pts', higherBetter: false };
    case 'rps':
      return { value: game.rps?.scores[id] ?? 0, unit: 'rounds', higherBetter: true };
    case 'trivia':
    case 'math':
    case 'higher_lower':
    case 'memory':
      return { value: score ?? 0, unit: 'pts', higherBetter: true };
    default:
      return score === undefined ? null : { value: score, unit: 'pts', higherBetter: true };
  }
}

function formatDelta(delta: number, unit: string): string {
  const rounded = unit === 'ms' || unit === 'taps' || unit === 'pts' || unit === 'rounds'
    ? Math.round(delta)
    : Number(delta.toFixed(3));
  return `${rounded} ${unit}`;
}

function soloTarget(game: MiniGameSession): { value: number; unit: string; higherBetter: boolean } | null {
  switch (game.kind) {
    case 'hex_tap':
      return { value: HEX_TAP_SOLO_PASS, unit: 'taps', higherBetter: true };
    case 'quick_draw':
      return { value: MYSTERY_QUICK_DRAW_TAPS, unit: 'taps', higherBetter: true };
    case 'precision':
      return { value: Math.round(MYSTERY_PRECISION_PASS / 10), unit: 'pts', higherBetter: true };
    case 'blind':
      return { value: MYSTERY_BLIND_WINDOW_MS, unit: 'ms', higherBetter: false };
    case 'card_higher_lower':
      return { value: game.cardHigherLower?.flipCount ?? 5, unit: 'pts', higherBetter: true };
    case 'speed_tap':
      return { value: 12, unit: 'taps', higherBetter: true };
    case 'guess_nearest':
      return game.guessNearest
        ? { value: game.guessNearest.tolerance, unit: game.guessNearest.unit, higherBetter: false }
        : null;
    case 'memory':
      return { value: (game.memorySequence ?? []).length, unit: 'steps', higherBetter: true };
    default:
      return null;
  }
}

export function contestMargin(
  game: MiniGameSession,
  id: string,
  rankedIds: string[],
  _edge: boolean,
  outcome: ContestResult['players'][number]['outcome'],
): string | null {
  if (game.mode === 'solo') {
    const metric = contestMetric(game, id);
    if (game.kind === 'card_higher_lower') {
      const points = game.cardHigherLower?.scores[id] ?? 0;
      const flips = game.cardHigherLower?.flipCount ?? 5;
      return `Score ${points} / ${flips}`;
    }
    if (game.kind === 'memory') {
      const correct = game.memoryCorrect[id] ?? 0;
      const target = (game.memorySequences[id] ?? game.memorySequence).length;
      const delta = correct - target;
      return delta >= 0
        ? `Score ${correct} / ${target} - cleared by +${delta}`
        : `Score ${correct} / ${target} - missed by ${Math.abs(delta)}`;
    }
    const target = soloTarget(game);
    if (metric && target) {
      const delta = target.higherBetter ? metric.value - target.value : target.value - metric.value;
      const scoreText = `${metric.value} / ${target.value}`;
      return delta >= 0
        ? `Score ${scoreText} - cleared by +${formatDelta(delta, metric.unit)}`
        : `Score ${scoreText} - missed by ${formatDelta(Math.abs(delta), metric.unit)}`;
    }
    if (game.kind === 'tic_tac_toe' || game.kind === 'connect_four') {
      return outcome === 'passed' ? 'Beat the bot' : 'Lost to the bot';
    }
    return outcome === 'passed' ? 'Cleared the target' : 'Missed the target';
  }

  if (game.kind === 'hot_potato') {
    const passes = game.hotPotato?.passCount ?? 0;
    return game.hotPotato?.loserId === id ? `Held the bomb after ${passes} passes` : `Safe after ${passes} passes`;
  }
  if (game.kind === 'card_higher_lower') {
    const points = game.cardHigherLower?.scores[id] ?? 0;
    const best = Math.max(0, ...Object.values(game.cardHigherLower?.scores ?? {}));
    if (outcome === 'winner') return `Won with ${points}`;
    if (outcome === 'loser') return `${best - points} behind`;
    return `${points} points`;
  }
  if (game.kind === 'tic_tac_toe' || game.kind === 'connect_four' || game.kind === 'split_or_steal') {
    if (outcome === 'tie') return 'Draw';
    if (outcome === 'winner') return 'Won the duel';
    if (outcome === 'loser') return 'Lost the duel';
    return null;
  }

  const mine = contestMetric(game, id);
  if (!mine) return outcome === 'tie' ? 'Tied' : null;
  const others = rankedIds.filter((other) => other !== id).map((other) => contestMetric(game, other)).filter((item): item is Metric => Boolean(item));
  if (others.length === 0) return null;
  const bestOther = mine.higherBetter
    ? Math.max(...others.map((item) => item.value))
    : Math.min(...others.map((item) => item.value));
  const delta = mine.higherBetter ? mine.value - bestOther : bestOther - mine.value;
  if (delta === 0) return 'Tied on score';
  if (delta > 0) return `Won by ${formatDelta(delta, mine.unit)}`;
  return `Lost by ${formatDelta(Math.abs(delta), mine.unit)}`;
}
