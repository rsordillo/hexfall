import { describe, expect, it } from 'vitest';
import {
  applyTicTacToeMove,
  chooseTicTacToeMove,
  emptyTicTacToeBoard,
  TIC_TAC_TOE_TURN_MS,
  ticTacToeDraw,
  ticTacToeWinner,
} from '../server/src/game/ticTacToe.ts';
import { createRng } from '../server/src/game/rng.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';

function startTicTacToeDuel(seedStart = 700) {
  for (let seed = seedStart; seed < seedStart + 120; seed++) {
    const room = makeRoom(2, seed);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    room.submitEncounter(room.players[0]!.id, 'fight');
    room.submitEncounter(room.players[1]!.id, 'fight');
    const murderer = room.players.find((p) => p.role === 'MURDERER' && p.isAlive);
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.miniGames[0]?.kind === 'tic_tac_toe') return room;
  }
  throw new Error('Could not roll a Tic-Tac-Toe duel');
}

describe('tic-tac-toe rules', () => {
  it('uses an 18 second turn timer and detects wins and draws', () => {
    expect(TIC_TAC_TOE_TURN_MS).toBe(18000);
    let board = emptyTicTacToeBoard();
    board = applyTicTacToeMove(board, 0, 'X');
    board = applyTicTacToeMove(board, 3, 'O');
    board = applyTicTacToeMove(board, 1, 'X');
    board = applyTicTacToeMove(board, 4, 'O');
    board = applyTicTacToeMove(board, 2, 'X');
    expect(ticTacToeWinner(board)).toBe('X');

    const draw = ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', 'X'] as const;
    expect(ticTacToeWinner([...draw])).toBeNull();
    expect(ticTacToeDraw([...draw])).toBe(true);
  });

  it('lets bots win, then block, then take the centre', () => {
    const rng = createRng(3);
    expect(chooseTicTacToeMove(['X', 'X', null, 'O', 'O', null, null, null, null], 'X', rng)).toBe(2);
    expect(chooseTicTacToeMove(['X', 'X', null, 'O', null, null, null, null, null], 'O', rng)).toBe(2);
    expect(chooseTicTacToeMove(emptyTicTacToeBoard(), 'X', rng)).toBe(4);
  });
});

describe('tic-tac-toe duels', () => {
  it('makes the loser drop 1 life on a win', () => {
    const room = startTicTacToeDuel();
    const game = room.miniGames[0]!;
    const xId = Object.entries(game.ticTacToe!.marks).find(([, mark]) => mark === 'X')![0];
    const oId = Object.entries(game.ticTacToe!.marks).find(([, mark]) => mark === 'O')![0];
    const x = room.playerById(xId)!;
    const o = room.playerById(oId)!;
    const xLives = x.lives;
    const oLives = o.lives;
    room.submitMinigame(xId, { gameId: game.id, tttIndex: 0 });
    room.submitMinigame(oId, { gameId: game.id, tttIndex: 3 });
    room.submitMinigame(xId, { gameId: game.id, tttIndex: 1 });
    room.submitMinigame(oId, { gameId: game.id, tttIndex: 4 });
    room.submitMinigame(xId, { gameId: game.id, tttIndex: 2 });
    expect(game.ticTacToe!.winnerId).toBe(xId);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(x.lives).toBe(xLives);
    expect(o.lives).toBe(oLives - 1);
  });

  it('keeps both players alive on a draw', () => {
    const room = startTicTacToeDuel(820);
    const game = room.miniGames[0]!;
    const xId = Object.entries(game.ticTacToe!.marks).find(([, mark]) => mark === 'X')![0];
    const oId = Object.entries(game.ticTacToe!.marks).find(([, mark]) => mark === 'O')![0];
    const x = room.playerById(xId)!;
    const o = room.playerById(oId)!;
    const xLives = x.lives;
    const oLives = o.lives;
    // X O X / X O O / O X X
    const moves: Array<[string, number]> = [
      [xId, 0], [oId, 1], [xId, 2],
      [oId, 4], [xId, 3], [oId, 5],
      [xId, 7], [oId, 6], [xId, 8],
    ];
    for (const [id, index] of moves) {
      room.submitMinigame(id, { gameId: game.id, tttIndex: index });
    }
    expect(game.ticTacToe!.draw).toBe(true);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(x.lives).toBe(xLives);
    expect(o.lives).toBe(oLives);
    expect(room.lastSummary.some((e) => e.duel?.draw || e.text.includes('drew') || e.text.includes('Draw! Both survive'))).toBe(true);
  });

  it('publishes which player is X and which is O for the host board', () => {
    const room = startTicTacToeDuel(760);
    const game = room.miniGames[0]!;
    const pub = room.toPublicState().miniGames.find((item) => item.id === game.id)!;
    expect(pub.ticTacToe?.seats).toHaveLength(2);
    const marks = Object.fromEntries((pub.ticTacToe?.seats ?? []).map((seat) => [seat.playerId, seat.mark]));
    expect(new Set(Object.values(marks))).toEqual(new Set(['X', 'O']));
    expect(pub.ticTacToe?.turnPlayerId).toBe(game.ticTacToe!.turnPlayerId);
    expect(marks[pub.ticTacToe!.turnPlayerId!]).toBe('X');
  });

  it('auto-places a random open square when a turn times out', () => {
    const room = startTicTacToeDuel(940);
    const game = room.miniGames[0]!;
    const turnId = game.ticTacToe!.turnPlayerId!;
    expect(game.ticTacToe!.board.every((cell) => cell === null)).toBe(true);
    room.tick((game.ticTacToe!.turnEndsAt ?? 0) + 1);
    expect(game.ticTacToe!.board.filter(Boolean)).toHaveLength(1);
    expect(game.ticTacToe!.turnPlayerId).not.toBe(turnId);
  });
});
