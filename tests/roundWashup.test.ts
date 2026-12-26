import { describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { DUEL_MINI_GAME_KINDS, FFA_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function openGroupContest(kind: 'trivia' | 'estimate') {
  for (let seed = 1; seed <= 80; seed++) {
    const room = makeRoom(4, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = FFA_MINI_GAME_KINDS.filter((item) => item !== kind);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((contest) => contest.kind === kind);
    if (game) return { room, game };
  }
  throw new Error(`Could not find a ${kind} contest`);
}

describe('host round wash-up', () => {
  it('reveals Estimate only when the contest locks and ranks equal guesses together ahead of no-shows', () => {
    const { room, game } = openGroupContest('estimate');
    const [a, b, c, away] = room.players;
    const answer = game.estimate!.answer;
    room.submitMinigame(a!.id, { gameId: game.id, estimateGuess: answer + 1 }, game.startedAt + 1);
    const prompt = room.toPrivateState(a!.id)?.prompt.miniGame;
    expect(prompt?.estimateReveal).toBeUndefined();
    expect(prompt?.answerFeedback).toBeUndefined();
    expect(room.toPublicState().roundWashup).toBeNull();
    room.submitMinigame(b!.id, { gameId: game.id, estimateGuess: answer - 1 }, game.startedAt + 2);
    room.submitMinigame(c!.id, { gameId: game.id, estimateGuess: answer + 100_000 }, game.startedAt + 3);
    room.expirePhase(room.phaseEndsAt!);

    const washup = room.toPublicState().roundWashup!;
    expect(room.phaseEndsAt).toBeNull();
    expect(room.toPrivateState(a!.id)?.prompt.estimateReveal).toMatchObject({ answer, guess: answer + 1 });
    expect(room.toPrivateState(away!.id)?.prompt.estimateReveal).toBeUndefined();
    const [contest] = washup.contests;
    expect(contest?.answers[0]?.answer).toBe(`${answer} ${game.estimate!.unit}`);
    expect(contest?.players.map(({ id, rank, noShow, outcome }) => ({ id, rank, noShow, outcome }))).toEqual([
      { id: a!.id, rank: 1, noShow: false, outcome: 'winner' },
      { id: b!.id, rank: 1, noShow: false, outcome: 'winner' },
      { id: c!.id, rank: 3, noShow: false, outcome: 'safe' },
      { id: away!.id, rank: null, noShow: true, outcome: 'loser' },
    ]);
    expect(washup.changes).toContainEqual({ id: away!.id, livesLost: 1, livesGained: 0, shieldsUsed: 0 });
    expect(GameRoom.fromSnapshot(room.toSnapshot(), 1).toPublicState().roundWashup).toEqual(washup);
    expect(GameRoom.fromSnapshot(room.toSnapshot(), 1).toPrivateState(a!.id)?.prompt.estimateReveal?.answer).toBe(answer);
    room.continueRound(room.round);
    expect(room.toPublicState().roundWashup).toBeNull();
  });

  it('does not damage a tied last place in a normal Estimate contest', () => {
    const { room, game } = openGroupContest('estimate');
    const answer = game.estimate!.answer;
    for (const [index, player] of room.players.entries()) {
      room.submitMinigame(player.id, { gameId: game.id, estimateGuess: answer + (index < 2 ? index : 10) }, game.startedAt + index);
    }
    const washup = room.toPublicState().roundWashup!;
    expect(washup.contests[0]?.players.map(({ rank, outcome }) => [rank, outcome])).toEqual([
      [1, 'winner'], [2, 'safe'], [3, 'tie'], [3, 'tie'],
    ]);
    expect(washup.changes).toEqual([]);
  });

  it('ranks equally correct, equally fast Quiz players together regardless of arrival order', () => {
    const { room, game } = openGroupContest('trivia');
    for (const [index, player] of room.players.entries()) {
      for (const [questionIndex, question] of game.triviaViews[player.id]!.entries()) {
        room.submitMinigame(player.id, { gameId: game.id, triviaIndex: question.answer, elapsedMs: index * 10 * (questionIndex ? -1 : 1) + 100 }, game.startedAt + index);
      }
    }
    const washup = room.toPublicState().roundWashup!;
    expect(washup.contests[0]?.players.map(({ rank, outcome }) => [rank, outcome])).toEqual(room.players.map(() => [1, 'tie']));
    expect(washup.changes).toEqual([]);
  });

  it('ranks a completed Quiz ahead of a partial attempt with the same correct count', () => {
    const { room, game } = openGroupContest('trivia');
    const [partial, complete] = room.players;
    const [partialQuestion] = game.triviaViews[partial!.id]!;
    room.submitMinigame(partial!.id, { gameId: game.id, triviaIndex: partialQuestion!.answer, elapsedMs: 100 }, game.startedAt + 1);
    for (const [index, question] of game.triviaViews[complete!.id]!.entries()) {
      room.submitMinigame(complete!.id, {
        gameId: game.id,
        triviaIndex: (question.answer + index) % question.options.length,
        elapsedMs: 200,
      }, game.startedAt + 2 + index);
    }
    room.expirePhase(room.phaseEndsAt!);
    const rows = room.toPublicState().roundWashup!.contests[0]!.players;
    expect(rows.slice(0, 2).map((row) => row.id)).toEqual([complete!.id, partial!.id]);
    expect(rows[1]!.score).toContain('Timed out');
  });

  it('does not damage the only contestant still alive after traps', () => {
    const { room } = openGroupContest('estimate');
    const [survivor, ...trapped] = room.players;
    for (const player of trapped) {
      player.lives = 1;
      room.pendingTraps.push(player.id);
    }
    room.expirePhase(room.phaseEndsAt!);
    expect(room.toPublicState().roundWashup?.changes.some(({ id }) => id === survivor!.id)).toBe(false);
    expect(room.winnerId).toBe(survivor!.id);
  });

  it.each(['false-start', 'timeout', 'equal-time'] as const)('draws a Reaction contest for %s without using arrival time', (opponent) => {
    const room = makeRoom(2, 4);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'reaction');
    for (const player of room.players) room.submitEncounter(player.id, 'fight');
    if (room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(room.murdererId!); } catch { /* optional */ }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    }
    const [game] = room.miniGames;
    expect(game?.kind).toBe('reaction');
    const tap = opponent === 'equal-time' ? { reactionMs: 250 } : { falseStart: true };
    room.submitMinigame(room.players[0]!.id, { gameId: game!.id, ...tap }, game!.startedAt + 1);
    if (opponent === 'timeout') room.expirePhase(room.phaseEndsAt!);
    else room.submitMinigame(room.players[1]!.id, { gameId: game!.id, ...tap }, game!.startedAt + 2);
    const washup = room.toPublicState().roundWashup!;
    expect(washup.contests[0]!.players.map((row) => row.outcome)).toEqual(['tie', 'tie']);
    if (opponent === 'equal-time') expect(washup.contests[0]!.players.map((row) => row.rank)).toEqual([1, 1]);
    expect(washup.changes).toEqual([]);
  });

  it('shows quiz correctness and the answer key only in the wash-up', () => {
    const { room, game } = openGroupContest('trivia');
    const [first, second] = room.players;
    for (let i = 0; i < game.triviaQuestions.length; i++) {
      const a = game.triviaViews[first!.id]![i]!;
      const b = game.triviaViews[second!.id]![i]!;
      room.submitMinigame(first!.id, { gameId: game.id, triviaIndex: a.answer, elapsedMs: 200 }, game.startedAt + 200 * (i + 1));
      room.submitMinigame(second!.id, { gameId: game.id, triviaIndex: (b.answer + 1) % b.options.length, elapsedMs: 50 }, game.startedAt + 200 * (i + 1));
    }
    expect(room.toPrivateState(second!.id)?.prompt.miniGame?.answerFeedback).toBeUndefined();
    expect(room.toPublicState().roundWashup).toBeNull();
    room.expirePhase(room.phaseEndsAt!);
    const [contest] = room.toPublicState().roundWashup!.contests;
    expect(contest?.answers).toEqual(game.triviaQuestions.map((q) => ({ prompt: q.prompt, answer: q.options[q.answer] })));
    expect(contest?.players.slice(0, 2).map((row) => [row.id, row.score])).toEqual([
      [first!.id, '2/2 correct · 0.4 s'],
      [second!.id, '0/2 correct · 0.1 s'],
    ]);
  });

  it('recaps a round with no contests, including life and tile changes but not who accused whom', () => {
    const room = makeRoom(3, 5);
    readyAll(room);
    const murderer = room.players.find((p) => p.id === room.murdererId)!;
    const [accuser, other] = room.players.filter((p) => p.id !== murderer.id);
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(accuser!.id, 1, 0);
    room.placePlayer(other!.id, 0, 1);
    const cracked = room.map.find((hex) => hex.q === 0 && hex.r === 1)!;
    cracked.cracking = true;
    accuser!.resources.food = 2;
    room.craft(accuser!.id, 'medkit');
    room.accuse(accuser!.id, murderer.id);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    room.expirePhase(room.phaseEndsAt!);

    const state = room.toPublicState();
    expect(state.roundWashup?.contests).toEqual([]);
    expect(state.roundWashup?.collapsed).toEqual([state.map.find((hex) => hex.q === 0 && hex.r === 1)?.label]);
    expect(state.roundWashup?.changes).toContainEqual({ id: accuser!.id, livesLost: 0, livesGained: 1, shieldsUsed: 0 });
    expect(state.lastSummary.map((event) => event.text).join(' ')).not.toMatch(/accus|murderer/i);
    const host = room.syncFor(null, true).public;
    const phone = room.syncFor(other!.id, false).public;
    for (const view of [host, phone]) {
      expect(view.lastSummary.every((event) => event.kind !== 'accusation' && !/accus|murderer/i.test(event.text))).toBe(true);
    }
    expect(phone.roundWashup).toBeNull();
  });
});

describe('centre brawl', () => {
  it('skips movement, chips through lives and shields, then escalates to one survivor even if nobody answers', () => {
    const room = makeRoom(20, 7);
    for (const hex of room.map) hex.collapsed = hex.q !== 0 || hex.r !== 0;
    for (const player of room.players) {
      player.lives = 4;
      player.shields = 1;
      player.edge = 1;
    }
    readyAll(room);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.living().every((p) => p.q === 0 && p.r === 0)).toBe(true);
    expect(room.miniGames).toHaveLength(1);
    expect(room.players.every((player) => player.edge === 1 && !player.usedEdgeThisGame)).toBe(true);
    expect(() => room.craft(room.players[0]!.id, 'medkit')).toThrow(/movement/i);
    room.expirePhase(room.phaseEndsAt!);
    const first = room.toPublicState().roundWashup!;
    expect(first.clash).toBe(1);
    expect(first.changes).toHaveLength(10);
    expect(first.changes.every((row) => row.shieldsUsed === 1 && row.livesLost === 0)).toBe(true);
    expect(room.living()).toHaveLength(20);

    const active = GameRoom.fromSnapshot(room.toSnapshot(), 1);
    active.continueRound(active.round);
    readyAll(active);
    active.expirePhase(active.phaseEndsAt!);
    expect(active.toPublicState().roundWashup?.clash).toBe(2);
    expect(active.toPublicState().roundWashup?.changes.every((row) => row.livesLost === 2)).toBe(true);
    for (let i = 0; i < 24 && !active.winnerId; i++) {
      active.continueRound(active.round);
      if (active.phase === 'NEXT_ROUND_READY') readyAll(active);
      expect(active.phase).toBe('MINIGAMES_AND_BOXES');
      active.expirePhase(active.phaseEndsAt!);
    }
    expect(active.living()).toHaveLength(1);
    expect(active.winnerId).toBe(active.living()[0]!.id);
    expect(active.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    expect(active.phaseEndsAt).toBeNull();
    active.skipTimer();
    expect(active.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    active.continueRound(active.round);
    expect(active.phase).toBe('GAME_OVER');
  });
});
