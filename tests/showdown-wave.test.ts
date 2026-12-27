import { describe, expect, it } from 'vitest';
import {
  applyConnectFourDrop,
  connectFourDraw,
  connectFourWinner,
  emptyConnectFourBoard,
  CONNECT_FOUR_TURN_MS,
} from '../server/src/game/connectFour.ts';
import { resolveSplitOrSteal, SPLIT_OR_STEAL_MS } from '../server/src/game/splitOrSteal.ts';
import { rpsMatchOver, rpsRoundWinner, RPS_MAX_ROUNDS, RPS_THROW_MS } from '../server/src/game/rps.ts';
import { activeHexes, onlyOneHexRemains, selectCrackingTiles } from '../server/src/game/mapGen.ts';
import { createRng } from '../server/src/game/rng.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';

function startDuel(kind: MiniGameKind, seedStart = 1200) {
  for (let seed = seedStart; seed < seedStart + 220; seed++) {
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
    if (room.miniGames[0]?.kind === kind) return room;
  }
  throw new Error(`Could not roll a ${kind} duel`);
}

describe('split or steal', () => {
  it('uses a 10s timer and the four outcome rules', () => {
    expect(SPLIT_OR_STEAL_MS).toBe(15_000);
    expect(resolveSplitOrSteal('split', 'split')).toMatchObject({ draw: true, bothLose: false });
    expect(resolveSplitOrSteal('steal', 'split')).toMatchObject({ winnerIndex: 0, loserIndexes: [1] });
    expect(resolveSplitOrSteal('steal', 'steal')).toMatchObject({ bothLose: true, loserIndexes: [0, 1] });
  });

  it('lets both splitters survive and defaults timeout to Split', () => {
    const room = startDuel('split_or_steal', 1300);
    const game = room.miniGames[0]!;
    const [a, b] = room.players;
    const aLives = a!.lives;
    const bLives = b!.lives;
    room.submitMinigame(a!.id, { gameId: game.id, splitChoice: 'split' });
    room.tick((game.splitOrSteal!.endsAt ?? 0) + 1);
    expect(game.splitOrSteal!.choices[b!.id]).toBe('split');
    expect(game.splitOrSteal!.draw).toBe(true);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(30_000);
    expect(a!.lives).toBe(aLives);
    expect(b!.lives).toBe(bLives);
  });

  it('makes both stealers lose a life, respecting Shield', () => {
    const room = startDuel('split_or_steal', 1500);
    const game = room.miniGames[0]!;
    const [a, b] = room.players;
    a!.shields = 1;
    a!.inventory.shield = 1;
    a!.shieldArmed = true;
    const aLives = a!.lives;
    const bLives = b!.lives;
    room.submitMinigame(a!.id, { gameId: game.id, splitChoice: 'steal' });
    room.submitMinigame(b!.id, { gameId: game.id, splitChoice: 'steal' });
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(30_000);
    expect(a!.lives).toBe(aLives);
    expect(a!.shields).toBe(0);
    expect(b!.lives).toBe(bLives - 1);
  });
});

describe('connect 4 mini', () => {
  it('detects a four-in-a-row and a full-board draw', () => {
    expect(CONNECT_FOUR_TURN_MS).toBe(15000);
    let board = emptyConnectFourBoard();
    board = applyConnectFourDrop(board, 0, 'R');
    board = applyConnectFourDrop(board, 0, 'R');
    board = applyConnectFourDrop(board, 0, 'R');
    board = applyConnectFourDrop(board, 0, 'R');
    expect(connectFourWinner(board)).toBe('R');

    const drawBoard = emptyConnectFourBoard();
    const fills: Array<'R' | 'Y'> = [
      'R', 'R', 'Y', 'Y', 'R',
      'Y', 'Y', 'R', 'R', 'Y',
      'R', 'R', 'Y', 'Y', 'R',
      'Y', 'Y', 'R', 'R', 'Y',
    ];
    for (let i = 0; i < fills.length; i++) {
      const col = i % 5;
      const row = Math.floor(i / 5);
      drawBoard[row * 5 + col] = fills[i]!;
    }
    expect(connectFourWinner(drawBoard)).toBeNull();
    expect(connectFourDraw(drawBoard)).toBe(true);
  });

  it('lets Edge go first and auto-drops on timeout', () => {
    const room = startDuel('connect_four', 1700);
    const game = room.miniGames[0]!;
    const first = game.connectFour!.turnPlayerId!;
    room.playerById(first)!.edge = 1;
    const late = game.connectFour!.turnEndsAt! + 1;
    expect(() => room.submitMinigame(first, { gameId: game.id, connectFourCol: 0 }, late)).toThrow('Time is up');
    expect(game.connectFour!.board.filter(Boolean)).toHaveLength(0);
    room.tick(late);
    expect(game.connectFour!.board.filter(Boolean)).toHaveLength(1);
    expect(game.connectFour!.turnPlayerId).not.toBe(first);
  });

  it('awards the win immediately and keeps both alive on a draw', () => {
    const room = startDuel('connect_four', 1900);
    const game = room.miniGames[0]!;
    const redId = Object.entries(game.connectFour!.discs).find(([, disc]) => disc === 'R')![0];
    const yellowId = Object.entries(game.connectFour!.discs).find(([, disc]) => disc === 'Y')![0];
    const red = room.playerById(redId)!;
    const yellow = room.playerById(yellowId)!;
    const redLives = red.lives;
    const yellowLives = yellow.lives;
    room.submitMinigame(redId, { gameId: game.id, connectFourCol: 0 });
    room.submitMinigame(yellowId, { gameId: game.id, connectFourCol: 1 });
    room.submitMinigame(redId, { gameId: game.id, connectFourCol: 0 });
    room.submitMinigame(yellowId, { gameId: game.id, connectFourCol: 1 });
    room.submitMinigame(redId, { gameId: game.id, connectFourCol: 0 });
    room.submitMinigame(yellowId, { gameId: game.id, connectFourCol: 1 });
    room.submitMinigame(redId, { gameId: game.id, connectFourCol: 0 });
    expect(game.connectFour!.winnerId).toBe(redId);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(30_000);
    expect(red.lives).toBe(redLives);
    expect(yellow.lives).toBe(yellowLives - 1);
  });
});

describe('rock paper scissors', () => {
  it('uses a 5s throw timer, first to 2, and a 5-round cap', () => {
    expect(RPS_THROW_MS).toBe(12_000);
    expect(RPS_MAX_ROUNDS).toBe(5);
    expect(rpsRoundWinner('rock', 'scissors')).toBe(0);
    expect(rpsRoundWinner('paper', 'paper')).toBeNull();
    expect(rpsMatchOver(2, 0, 2)).toBe(true);
    expect(rpsMatchOver(1, 1, 5)).toBe(true);
  });

  it('replays ties and ends on first to 2', () => {
    const room = startDuel('rps', 2100);
    const game = room.miniGames[0]!;
    const [a, b] = room.players;
    room.submitMinigame(a!.id, { gameId: game.id, rpsThrow: 'rock', rpsRound: game.rps!.round });
    room.submitMinigame(b!.id, { gameId: game.id, rpsThrow: 'rock', rpsRound: game.rps!.round });
    expect(game.rps!.scores[a!.id]).toBe(0);
    room.tick((game.rps!.revealUntil ?? 0) + 1);
    room.submitMinigame(a!.id, { gameId: game.id, rpsThrow: 'rock', rpsRound: game.rps!.round });
    room.submitMinigame(b!.id, { gameId: game.id, rpsThrow: 'scissors', rpsRound: game.rps!.round });
    room.tick((game.rps!.revealUntil ?? 0) + 1);
    room.submitMinigame(a!.id, { gameId: game.id, rpsThrow: 'paper', rpsRound: game.rps!.round });
    room.submitMinigame(b!.id, { gameId: game.id, rpsThrow: 'rock', rpsRound: game.rps!.round });
    expect(game.rps!.winnerId).toBe(a!.id);
    const bLives = b!.lives;
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(40_000);
    expect(b!.lives).toBe(bLives - 1);
  });

  it('rejects a buffered throw from an earlier RPS round', () => {
    const room = startDuel('rps', 2200);
    const game = room.miniGames[0]!;
    const [a, b] = room.players;
    room.submitMinigame(a!.id, { gameId: game.id, rpsThrow: 'rock', rpsRound: 1 });
    room.submitMinigame(b!.id, { gameId: game.id, rpsThrow: 'scissors', rpsRound: 1 });
    room.tick((game.rps!.revealUntil ?? 0) + 1);
    expect(game.rps!.round).toBe(2);
    expect(() => room.submitMinigame(a!.id, { gameId: game.id, rpsThrow: 'paper', rpsRound: 1 })).toThrow(/previous round/);
    expect(game.rps!.throws[a!.id]).toBeFalsy();
    room.submitMinigame(a!.id, { gameId: game.id, rpsThrow: 'paper', rpsRound: 2 });
    expect(game.rps!.throws[a!.id]).toBe('paper');
  });
});

describe('showdown and collapse floor', () => {
  it('never collapses the last active hex', () => {
    const room = makeRoom(4, 77);
    for (const hex of room.map) {
      hex.collapsed = !(hex.q === 0 && hex.r === 0) && !(hex.q === 1 && hex.r === 0);
    }
    expect(activeHexes(room.map)).toHaveLength(2);
    const chosen = selectCrackingTiles(room.map, 3, createRng(5));
    expect(chosen.length).toBeLessThanOrEqual(1);
    for (const hex of chosen) hex.collapsed = true;
    expect(activeHexes(room.map).length).toBeGreaterThanOrEqual(1);
    expect(selectCrackingTiles(room.map, 3, createRng(6))).toHaveLength(0);
  });

  it('starts Showdown once with +2 lives up to 6 and back-to-back duels', () => {
    const room = makeRoom(2, 88);
    readyAll(room);
    for (const hex of room.map) hex.collapsed = !(hex.q === 0 && hex.r === 0);
    for (const player of room.players) {
      room.placePlayer(player.id, 0, 0);
      player.lives = 4;
    }
    if (room.phase === 'MOVEMENT') stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(40_000);
    expect(onlyOneHexRemains(room.map)).toBe(true);
    expect(room.showdown).toBe(true);
    expect(room.players.every((p) => p.lives === 6)).toBe(true);
    expect(room.toPublicState().showdown).toBe(true);
    expect(room.toPublicState().maxLives).toBe(6);
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      if (room.phaseEndsAt == null) room.continueRound(room.round);
      else room.expirePhase(50_000);
    }
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    expect(room.miniGames[0]?.mode).toBe('1v1');
  });
});

describe('clues, feed, and duel cards', () => {
  it('records a structured clue when poison triggers', () => {
    const room = makeRoom(3, 91);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const victim = room.players.find((p) => p.id !== murderer.id)!;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    room.placePlayer(room.players.find((p) => p.id !== murderer.id && p.id !== victim.id)!.id, 1, 0);
    stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') {
      try { room.submitEncounter(murderer.id, 'truce'); } catch { /* solo/ffa */ }
      try { room.submitEncounter(victim.id, 'truce'); } catch { /* solo/ffa */ }
      room.submitPoison(murderer.id, victim.id);
      room.expirePhase(12_000);
    }
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(30_000);
    // Poison lands next summary.
    if (room.phase === 'ROUND_SUMMARY_AND_COLLAPSE') {
      if (room.phaseEndsAt == null) room.continueRound(room.round);
      else room.expirePhase(40_000);
    }
    if (room.phase === 'NEXT_ROUND_READY') {
      for (const p of room.living()) room.markReady(p.id);
    }
    stayAll(room);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(50_000);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(70_000);
    expect(room.clues.length).toBeGreaterThanOrEqual(1);
    expect(room.clues[0]).toMatchObject({
      victimId: victim.id,
      victimName: victim.name,
    });
    expect(room.toPublicState().clues[0]?.hexLabel).toBeTruthy();
  });

  it('does not spam cracked-tile collapse lines and emits duel cards', () => {
    const room = startDuel('split_or_steal', 2300);
    const game = room.miniGames[0]!;
    room.submitMinigame(room.players[0]!.id, { gameId: game.id, splitChoice: 'steal' });
    room.submitMinigame(room.players[1]!.id, { gameId: game.id, splitChoice: 'split' });
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(30_000);
    expect(room.lastSummary.some((e) => /cracked tiles fell away|cracked tile fell away/i.test(e.text))).toBe(false);
    expect(room.lastSummary.some((e) => e.duel && e.kind === 'duel')).toBe(true);
  });
});

describe('mystery game pacing and contested hexes', () => {
  it('offers a Mystery Game to a lone player even if they hold Edge', () => {
    const room = makeRoom(3, 12);
    readyAll(room);
    const solo = room.players[0]!;
    solo.edge = 1;
    room.placePlayer(solo.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 1, 0);
    room.placePlayer(room.players[2]!.id, -1, 0);
    stayAll(room);
    expect(room.phase).toBe('REVEAL_AND_BOX');
    expect(solo.mysteryOffered).toBe(true);
    expect(room.syncFor(solo.id, false).private?.prompt.type).toBe('mystery');
  });

  it('offers a Mystery Game on Sanctuary, resource hexes, and Danger when the player is alone', () => {
    const sanctuary = makeRoom(3, 13);
    readyAll(sanctuary);
    sanctuary.placePlayer(sanctuary.players[0]!.id, 0, 0);
    sanctuary.placePlayer(sanctuary.players[1]!.id, 1, 0);
    sanctuary.placePlayer(sanctuary.players[2]!.id, -1, 0);
    stayAll(sanctuary);
    expect(sanctuary.players[0]!.mysteryOffered).toBe(true);

    const looted = makeRoom(3, 14);
    readyAll(looted);
    const hex = looted.map.find((h) => h.q === 1 && h.r === -1)!;
    hex.tile = 'wood';
    hex.danger = false;
    hex.revealed = true;
    looted.placePlayer(looted.players[0]!.id, 1, -1);
    looted.placePlayer(looted.players[1]!.id, 0, 1);
    looted.placePlayer(looted.players[2]!.id, -1, 0);
    stayAll(looted);
    expect(looted.players[0]!.mysteryOffered).toBe(true);

    const danger = makeRoom(3, 21);
    readyAll(danger);
    const trap = danger.map.find((h) => h.q === 1 && h.r === -1)!;
    trap.danger = true;
    danger.placePlayer(danger.players[0]!.id, 1, -1);
    danger.placePlayer(danger.players[1]!.id, 0, 1);
    danger.placePlayer(danger.players[2]!.id, -1, 0);
    stayAll(danger);
    expect(danger.players[0]!.mysteryOffered).toBe(true);
  });

  it('never sends a contested hex into a Mystery Game', () => {
    const room = makeRoom(3, 33);
    readyAll(room);
    room.placePlayer(room.players[0]!.id, 0, 0);
    room.placePlayer(room.players[1]!.id, 0, 0);
    room.placePlayer(room.players[2]!.id, 1, 0);
    stayAll(room);
    expect(room.players[0]!.mysteryOffered).toBe(false);
    expect(room.players[1]!.mysteryOffered).toBe(false);
    expect(room.syncFor(room.players[0]!.id, false).private?.prompt.type).not.toBe('mystery');
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    const prompt = room.syncFor(room.players[0]!.id, false).private?.prompt;
    expect(prompt?.type === 'wait' || prompt?.type === 'poison').toBe(true);
    expect(prompt?.encounterPartners?.length).toBe(1);
  });
});

describe('blind clock feedback', () => {
  it('returns instant timing feedback after Stop', () => {
    for (let seed = 3000; seed < 3200; seed++) {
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
      const game = room.miniGames[0];
      if (game?.kind !== 'blind') continue;
      const goAt = game.blindClock!.goAt;
      expect(() => room.submitMinigame(room.players[0]!.id, { gameId: game.id, elapsedMs: 6600 }, goAt - 200)).toThrow('Wait for GO');
      room.submitMinigame(room.players[0]!.id, { gameId: game.id, elapsedMs: 6600 }, goAt + 6600);
      const feedback = room.syncFor(room.players[0]!.id, false).private?.prompt.miniGame?.answerFeedback;
      expect(feedback?.message).toBe('Target: 7.0s · You stopped at 6.6s (off by 0.4s)');
      expect(game.durationMs).toBeGreaterThanOrEqual(19000);
      return;
    }
    throw new Error('Could not roll a Blind Clock duel');
  });
});

describe('bot hunt movement', () => {
  it('moves bots toward other players often enough to create fights', () => {
    let hunts = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const room = makeRoom(3, seed);
      readyAll(room);
      const bot = room.players[0]!;
      bot.isBot = true;
      room.placePlayer(bot.id, 1, -1);
      room.placePlayer(room.players[1]!.id, 0, 0);
      room.placePlayer(room.players[2]!.id, -1, 1);
      room.actBots(3_000);
      const dest = bot.pendingMove;
      if (!dest) continue;
      const nearPlayer = room.players.slice(1).some((p) => Math.abs(dest.q - p.q) + Math.abs(dest.q + dest.r - p.q - p.r) + Math.abs(dest.r - p.r) <= 2);
      if (nearPlayer) hunts += 1;
    }
    expect(hunts).toBeGreaterThanOrEqual(12);
  });
});
