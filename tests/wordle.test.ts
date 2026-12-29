import { describe, expect, it } from 'vitest';
import { BRAWL_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { evaluateWordleGuess } from '../shared/wordle.ts';
import { compareWordleProgress } from '../server/src/game/wordle.ts';
import { wordleBankSize } from '../server/src/game/wordleBank.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function forceBrawl() {
  for (let seed = 10; seed < 240; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== 'wordle');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === 'wordle');
    if (game) return { room, game };
  }
  throw new Error('Could not roll wordle brawl');
}

function startDuel(seedStart = 2100) {
  for (let seed = seedStart; seed < seedStart + 260; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((kind) => kind !== 'wordle');
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    const murderer = room.players.find((p) => p.role === 'MURDERER' && p.isAlive);
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.miniGames[0]?.kind === 'wordle') return room;
  }
  throw new Error('Could not roll a wordle duel');
}

describe('wordle', () => {
  it('scores duplicate letters with standard green/yellow/gray rules', () => {
    expect(evaluateWordleGuess('TREE', 'TREE')).toEqual(['green', 'green', 'green', 'green']);
    expect(evaluateWordleGuess('EELS', 'ELSE')).toEqual(['green', 'yellow', 'yellow', 'yellow']);
    expect(evaluateWordleGuess('ALLE', 'BALL')).toEqual(['yellow', 'yellow', 'green', 'gray']);
    expect(evaluateWordleGuess('BOOK', 'COOL')).toEqual(['gray', 'green', 'green', 'gray']);
    expect(evaluateWordleGuess('XXXX', 'TREE')).toEqual(['gray', 'gray', 'gray', 'gray']);
    expect(compareWordleProgress(
      { solved: false, guesses: [] },
      { solved: false, guesses: [] },
    )).toBe(0);
    expect(wordleBankSize()).toBeGreaterThanOrEqual(150);
    expect(wordleBankSize()).toBeLessThanOrEqual(220);
    expect(BRAWL_MINI_GAME_KINDS).toContain('wordle');
    expect(DUEL_MINI_GAME_KINDS).toContain('wordle');
  });

  it('ends a Brawl as soon as N-1 players solve and the last player loses', () => {
    const { room, game } = forceBrawl();
    const secret = game.wordle!.secret;
    const [a, b, c] = game.playerIds;
    room.submitMinigame(a!, { gameId: game.id, wordleGuess: secret }, game.playStartsAt + 20);
    expect(game.wordle!.revealed).toBe(false);
    room.submitMinigame(b!, { gameId: game.id, wordleGuess: secret }, game.playStartsAt + 40);
    expect(game.wordle!.revealed).toBe(true);
    expect(game.wordle!.loserId).toBe(c);
    expect(game.wordle!.solved[c!]).toBe(false);
  });

  it('lets the first duel solver win immediately', () => {
    const room = startDuel();
    const game = room.miniGames[0]!;
    const [a, b] = game.playerIds;
    room.submitMinigame(a!, { gameId: game.id, wordleGuess: game.wordle!.secret }, game.playStartsAt + 25);
    expect(game.wordle!.revealed).toBe(true);
    expect(game.wordle!.winnerId).toBe(a);
    expect(game.wordle!.loserId).toBe(b);
  });

  it('resolves a timeout by best guess progress and hides letters on the host', () => {
    const room = startDuel(2400);
    const game = room.miniGames[0]!;
    const [a, b] = game.playerIds;
    const secret = game.wordle!.secret;
    const weak = secret === 'FIRE' ? 'GOLD' : 'FIRE';
    room.submitMinigame(a!, { gameId: game.id, wordleGuess: secret[0] + 'AAA' }, game.playStartsAt + 30);
    room.submitMinigame(b!, { gameId: game.id, wordleGuess: weak }, game.playStartsAt + 50);
    const host = room.toPublicState(game.playStartsAt + 60).miniGames[0]!;
    const encoded = JSON.stringify(host.wordle);
    expect(host.wordle?.secret).toBeNull();
    expect(encoded).not.toContain(secret);
    for (const id of game.playerIds) {
      for (const guess of game.wordle!.guesses[id] ?? []) {
        expect(encoded.includes(`"${guess.word}"`)).toBe(false);
      }
    }
    room.tick((game.wordle!.endsAt ?? 0) + 1);
    expect(game.wordle!.revealed).toBe(true);
    expect(room.toPublicState().miniGames[0]?.wordle?.secret).toBe(secret);
  });

  it('draws an idle duel timeout instead of awarding a NaN winner', () => {
    const room = startDuel(2700);
    const game = room.miniGames[0]!;
    room.tick((game.wordle!.endsAt ?? 0) + 1);
    expect(game.wordle!.revealed).toBe(true);
    expect(game.wordle!.draw).toBe(true);
    expect(game.wordle!.winnerId).toBeNull();
  });

  it('reveals the word to every seat and the host after each way a round can end', () => {
    const assertReveal = (room: ReturnType<typeof startDuel>, gameId: string, secret: string, at: number) => {
      const host = room.toPublicState(at).miniGames.find((item) => item.id === gameId);
      expect(host?.wordle?.revealed).toBe(true);
      expect(host?.wordle?.secret).toBe(secret);
      expect(room.phase).toBe('MINIGAMES_AND_BOXES');
      for (const player of room.players) {
        const priv = room.syncFor(player.id, false, at).private;
        if (priv?.prompt.type === 'minigame') {
          expect(priv.prompt.miniGame?.wordle?.secret).toBe(secret);
        }
      }
    };

    const solved = startDuel(2800);
    const solvedGame = solved.miniGames[0]!;
    const [winner, loser] = solvedGame.playerIds;
    solved.submitMinigame(winner!, { gameId: solvedGame.id, wordleGuess: solvedGame.wordle!.secret }, solvedGame.playStartsAt + 25);
    assertReveal(solved, solvedGame.id, solvedGame.wordle!.secret, solvedGame.playStartsAt + 30);
    expect(solved.syncFor(loser!, false, solvedGame.playStartsAt + 30).private?.prompt.miniGame?.wordle?.secret).toBe(solvedGame.wordle!.secret);

    const failed = startDuel(2900);
    const failedGame = failed.miniGames[0]!;
    const miss = failedGame.wordle!.secret === 'FIRE' ? 'GOLD' : 'FIRE';
    for (let i = 0; i < 6; i++) {
      failed.submitMinigame(failedGame.playerIds[0]!, { gameId: failedGame.id, wordleGuess: miss }, failedGame.playStartsAt + 20 + i);
      failed.submitMinigame(failedGame.playerIds[1]!, { gameId: failedGame.id, wordleGuess: miss }, failedGame.playStartsAt + 40 + i);
    }
    expect(failedGame.wordle!.revealed).toBe(true);
    assertReveal(failed, failedGame.id, failedGame.wordle!.secret, failedGame.playStartsAt + 80);

    const timed = startDuel(3000);
    const timedGame = timed.miniGames[0]!;
    timed.tick((timedGame.wordle!.endsAt ?? 0) + 1);
    assertReveal(timed, timedGame.id, timedGame.wordle!.secret, (timedGame.wordle!.revealUntil ?? 0) - 10);

    const brawl = forceBrawl();
    const [a, b, c] = brawl.game.playerIds;
    brawl.room.submitMinigame(a!, { gameId: brawl.game.id, wordleGuess: brawl.game.wordle!.secret }, brawl.game.playStartsAt + 20);
    brawl.room.submitMinigame(b!, { gameId: brawl.game.id, wordleGuess: brawl.game.wordle!.secret }, brawl.game.playStartsAt + 40);
    assertReveal(brawl.room, brawl.game.id, brawl.game.wordle!.secret, brawl.game.playStartsAt + 50);
    expect(brawl.room.syncFor(c!, false, brawl.game.playStartsAt + 50).private?.prompt.miniGame?.wordle?.secret).toBe(brawl.game.wordle!.secret);

    const reconnect = startDuel(3100);
    const reconnectGame = reconnect.miniGames[0]!;
    reconnect.submitMinigame(reconnectGame.playerIds[0]!, { gameId: reconnectGame.id, wordleGuess: reconnectGame.wordle!.secret }, reconnectGame.playStartsAt + 25);
    reconnect.markDisconnected(reconnectGame.playerIds[1]!);
    const back = reconnect.syncFor(reconnectGame.playerIds[1]!, false, reconnectGame.playStartsAt + 40).private;
    expect(back?.prompt.miniGame?.wordle?.secret).toBe(reconnectGame.wordle!.secret);

    const eliminated = startDuel(3200);
    const eliminatedGame = eliminated.miniGames[0]!;
    eliminated.submitMinigame(eliminatedGame.playerIds[0]!, { gameId: eliminatedGame.id, wordleGuess: eliminatedGame.wordle!.secret }, eliminatedGame.playStartsAt + 25);
    const out = eliminated.playerById(eliminatedGame.playerIds[1]!)!;
    out.isAlive = false;
    expect(eliminated.toPublicState(eliminatedGame.playStartsAt + 40).miniGames[0]?.wordle?.secret).toBe(eliminatedGame.wordle!.secret);
    expect(eliminated.syncFor(out.id, false, eliminatedGame.playStartsAt + 40).private?.prompt.type).toBe('spectate');
  });

  it('keeps the word hidden until reveal, then holds it long enough and on wash-up', () => {
    const room = startDuel(3300);
    const game = room.miniGames[0]!;
    const secret = game.wordle!.secret;
    expect(room.toPublicState(game.playStartsAt + 10).miniGames[0]?.wordle?.secret).toBeNull();
    expect(JSON.stringify(room.syncFor(game.playerIds[0]!, false, game.playStartsAt + 10).private)).not.toContain(`"secret":"${secret}"`);
    room.submitMinigame(game.playerIds[0]!, { gameId: game.id, wordleGuess: secret }, game.playStartsAt + 25);
    const revealUntil = game.wordle!.revealUntil!;
    room.tick(revealUntil - 1);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.toPublicState(revealUntil - 1).miniGames[0]?.wordle?.secret).toBe(secret);
    room.tick(revealUntil + 1);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    expect(room.toPublicState().roundWashup?.contests[0]?.answers[0]?.answer).toBe(secret);
    expect(room.syncFor(game.playerIds[1]!, false).private?.roundResults[0]?.answers[0]?.answer).toBe(secret);
  });

  it('shifts Four Letter Dash clocks across host pause and resume', () => {
    const room = startDuel(3400);
    const game = room.miniGames[0]!;
    const endsAt = game.wordle!.endsAt!;
    room.pause(game.playStartsAt + 1_000);
    room.tick(game.playStartsAt + 21_000);
    expect(game.wordle!.revealed).toBe(false);
    room.resume(game.playStartsAt + 21_000);
    expect(game.wordle!.endsAt).toBe(endsAt + 20_000);
    room.tick(endsAt + 10);
    expect(game.wordle!.revealed).toBe(false);
    room.submitMinigame(game.playerIds[0]!, { gameId: game.id, wordleGuess: game.wordle!.secret }, endsAt + 20);
    const revealUntil = game.wordle!.revealUntil!;
    room.pause(revealUntil - 500);
    room.resume(revealUntil + 10_000);
    expect(game.wordle!.revealUntil).toBe(revealUntil + 10_500);
    room.tick(revealUntil + 10_100);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.toPublicState().miniGames[0]?.wordle?.secret).toBe(game.wordle!.secret);
  });
});
