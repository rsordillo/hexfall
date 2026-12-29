import { describe, expect, it } from 'vitest';
import { GAME_RULES, GAME_TITLES, trustOrTrickChoiceLabel } from '../shared/gameRules.ts';
import { MINI_GAME_CATALOG } from '../shared/miniGameCatalog.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';

const OLD_VISIBLE_NAMES = [
  'Wordle',
  '4-Letter Wordle',
  'Pointless',
  'POINTLESS',
  'Connect Four',
  'Connect 4',
  'Split or Steal',
];

function startDuel(kind: MiniGameKind, seedStart: number) {
  for (let seed = seedStart; seed < seedStart + 260; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    const murderer = room.players.find((player) => player.role === 'MURDERER' && player.isAlive);
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.miniGames[0]?.kind === kind) return room;
  }
  throw new Error(`Could not roll a ${kind} duel`);
}

describe('renamed mini-game titles', () => {
  it('keeps the four owner titles in GAME_TITLES and the host catalog', () => {
    expect(GAME_TITLES.wordle).toBe('Four Letter Dash');
    expect(GAME_TITLES.pointless).toBe('Obscure');
    expect(GAME_TITLES.connect_four).toBe('Four in a Row');
    expect(GAME_TITLES.split_or_steal).toBe('Trust or Trick');
    for (const kind of ['wordle', 'pointless', 'connect_four', 'split_or_steal'] as const) {
      expect(MINI_GAME_CATALOG[kind].title).toBe(GAME_TITLES[kind]);
    }
    const visible = [
      ...Object.values(GAME_TITLES),
      ...Object.values(GAME_RULES),
      ...Object.values(MINI_GAME_CATALOG).flatMap((entry) => [entry.title, entry.description]),
    ].join('\n');
    for (const oldName of OLD_VISIBLE_NAMES) {
      expect(visible).not.toContain(oldName);
    }
    expect(GAME_RULES.split_or_steal).toContain('Trust');
    expect(GAME_RULES.split_or_steal).toContain('Trick');
    expect(GAME_RULES.pointless).not.toMatch(/pointless/i);
    expect(MINI_GAME_CATALOG.pointless.description).toMatch(/obscure/i);
  });

  it('shows Trust and Trick in results and keeps the same payoffs', () => {
    expect(trustOrTrickChoiceLabel('split')).toBe('Trust');
    expect(trustOrTrickChoiceLabel('steal')).toBe('Trick');

    const bothTrust = startDuel('split_or_steal', 4100);
    const trustGame = bothTrust.miniGames[0]!;
    bothTrust.submitMinigame(trustGame.playerIds[0]!, { gameId: trustGame.id, splitChoice: 'split' });
    bothTrust.submitMinigame(trustGame.playerIds[1]!, { gameId: trustGame.id, splitChoice: 'split' });
    expect(trustGame.splitOrSteal?.draw).toBe(true);
    expect(bothTrust.toPublicState().miniGames[0]?.prompt).toBe('Trust or Trick reveal');
    expect(bothTrust.toPublicState().miniGames[0]?.progress).toContain('Trust');
    expect(bothTrust.toPublicState().miniGames[0]?.progress).not.toMatch(/split|steal/i);
    for (const id of trustGame.playerIds) {
      expect(bothTrust.syncFor(id, false).private?.prompt.miniGame?.splitOrSteal?.resultMessage).toBe('Both Trust! You both survive.');
    }

    const trickWins = startDuel('split_or_steal', 4300);
    const trickGame = trickWins.miniGames[0]!;
    const [winner, loser] = trickGame.playerIds;
    trickWins.submitMinigame(winner!, { gameId: trickGame.id, splitChoice: 'steal' });
    trickWins.submitMinigame(loser!, { gameId: trickGame.id, splitChoice: 'split' });
    expect(trickGame.splitOrSteal?.winnerId).toBe(winner);
    expect(trickWins.syncFor(winner!, false).private?.prompt.miniGame?.splitOrSteal?.resultMessage).toBe('You Trick! Opponent loses a life.');
    expect(trickWins.syncFor(loser!, false).private?.prompt.miniGame?.splitOrSteal?.resultMessage).toBe('They Tricked! You lose a life.');

    const bothTrick = startDuel('split_or_steal', 4500);
    const bothGame = bothTrick.miniGames[0]!;
    bothTrick.submitMinigame(bothGame.playerIds[0]!, { gameId: bothGame.id, splitChoice: 'steal' });
    bothTrick.submitMinigame(bothGame.playerIds[1]!, { gameId: bothGame.id, splitChoice: 'steal' });
    expect(bothGame.splitOrSteal?.bothLose).toBe(true);
    expect(bothTrick.syncFor(bothGame.playerIds[0]!, false).private?.prompt.miniGame?.splitOrSteal?.resultMessage).toBe('Both Trick! You both lose a life.');
  });

  it('uses the new titles on live prompts and wash-up answers', () => {
    const wordle = startDuel('wordle', 4700);
    const wordleGame = wordle.miniGames[0]!;
    expect(wordle.toPublicState(wordleGame.playStartsAt + 10).miniGames[0]?.prompt).toBe('Four Letter Dash');
    expect(wordle.syncFor(wordleGame.playerIds[0]!, false, wordleGame.playStartsAt + 10).private?.prompt.miniGame?.title).toBe('Four Letter Dash');
    wordle.submitMinigame(wordleGame.playerIds[0]!, { gameId: wordleGame.id, wordleGuess: wordleGame.wordle!.secret }, wordleGame.playStartsAt + 25);
    expect(wordle.toPublicState(wordleGame.playStartsAt + 30).miniGames[0]?.prompt).toContain('Four Letter Dash');
    expect(wordle.toPublicState(wordleGame.playStartsAt + 30).miniGames[0]?.prompt).toContain(wordleGame.wordle!.secret);
    wordle.tick((wordleGame.wordle!.revealUntil ?? wordleGame.playStartsAt) + 1);

    const connect = startDuel('connect_four', 4900);
    expect(connect.toPublicState().miniGames[0]?.prompt).toBe('Four in a Row');

    const pointless = startDuel('pointless', 5100);
    const pointlessGame = pointless.miniGames[0]!;
    const low = [...pointlessGame.pointless!.category.answers].sort((a, b) => a.score - b.score)[0]!;
    const high = [...pointlessGame.pointless!.category.answers].sort((a, b) => b.score - a.score)[0]!;
    pointless.submitMinigame(pointlessGame.playerIds[0]!, { gameId: pointlessGame.id, pointlessAnswer: low.canonical }, pointlessGame.playStartsAt + 20);
    pointless.submitMinigame(pointlessGame.playerIds[1]!, { gameId: pointlessGame.id, pointlessAnswer: high.canonical }, pointlessGame.playStartsAt + 40);
    if (pointless.phase === 'MINIGAMES_AND_BOXES') pointless.expirePhase(pointlessGame.playStartsAt + 8000);
    const contest = pointless.toPublicState().roundWashup?.contests.find((item) => item.kind === 'pointless');
    expect(contest?.answers[0]?.answer ?? '').not.toMatch(/Pointless/i);
    if ((contest?.answers[0]?.answer ?? '').includes('(0)')) {
      expect(contest?.answers[0]?.answer).toContain('Obscure (0)');
    }
    expect(wordle.toPublicState().roundWashup?.contests.find((item) => item.kind === 'wordle')?.answers[0]?.prompt).toBe('Four Letter Dash');
  });
});
