import { describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import {
  consumeHexMystery,
  hexMysteryAvailable,
  mysteryWinCondition,
  normalizeMysteryChoice,
} from '../server/src/game/mysteryBox.ts';
import { SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import {
  finishMinigamesWithScores,
  finishSummary,
  makeRoom,
  readyAll,
  resolveEncountersPeacefully,
  skipSolos,
  stayAll,
} from './helpers.ts';

function placeApart(room: ReturnType<typeof makeRoom>) {
  room.placePlayer(room.players[0]!.id, 0, 0);
  room.placePlayer(room.players[1]!.id, 1, 0);
  if (room.players[2]) room.placePlayer(room.players[2]!.id, -1, 0);
}

function keepApartHexes(room: ReturnType<typeof makeRoom>) {
  for (const hex of room.map) {
    if ((hex.q === 0 && hex.r === 0) || (hex.q === 1 && hex.r === 0) || (hex.q === -1 && hex.r === 0)) {
      hex.collapsed = false;
      hex.cracking = false;
    }
  }
}

function offerSoloGame(seed = 31) {
  const room = makeRoom(3, seed);
  readyAll(room);
  placeApart(room);
  stayAll(room);
  const solo = room.players[0]!;
  expect(room.phase).toBe('REVEAL_AND_BOX');
  expect(solo.mysteryOffered).toBe(true);
  return { room, solo };
}

function resourceTotal(player: { resources: { wood: number; food: number; iron: number } }): number {
  return player.resources.wood + player.resources.food + player.resources.iron;
}

function forceMysteryKind(kind: (typeof SOLO_MINI_GAME_KINDS)[number], seedStart = 40) {
  for (let seed = seedStart; seed < seedStart + 80; seed++) {
    const { room, solo } = offerSoloGame(seed);
    solo.mysteryKind = kind;
    room.submitMystery(solo.id, 'play');
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.mode === 'solo' && item.playerIds.includes(solo.id));
    if (game?.kind === kind) return { room, solo, game };
  }
  throw new Error(`Could not start solo ${kind}`);
}

describe('mystery game play and skip', () => {
  it('normalizes Play and the legacy Flip/Open choices', () => {
    expect(normalizeMysteryChoice('play')).toBe('play');
    expect(normalizeMysteryChoice('flip')).toBe('play');
    expect(normalizeMysteryChoice('open')).toBe('play');
    expect(normalizeMysteryChoice('skip')).toBe('skip');
    expect(normalizeMysteryChoice('nope')).toBeNull();
  });

  it('shows the rolled Mystery Box reward before Play or Skip', () => {
    const { room, solo } = offerSoloGame(31);
    expect(['wood', 'food', 'iron', 'life']).toContain(solo.mysteryReward);
    const preview = room.syncFor(solo.id, false).private?.mysteryReward;
    expect(preview).toMatch(/^Mystery Box reward: \+1 (Wood|Food|Iron|Extra Life)$/);
    expect(room.syncFor(solo.id, false).private?.prompt.mysteryReward).toBe(preview);
    expect(room.syncFor(solo.id, false).private?.mysteryPlayable).toBe(true);
  });

  it('never offers Extra Life when the player is already at the life cap', () => {
    const { room, solo } = offerSoloGame(32);
    solo.lives = 4;
    room['offerMysteryBoxes']();
    expect(solo.mysteryReward).not.toBe('life');
  });

  it('awards the previewed Extra Life on a Mystery Game win', () => {
    const { room, solo, game } = forceMysteryKind('precision', 111);
    solo.mysteryReward = 'life';
    solo.lives = 3;
    room.submitMinigame(solo.id, { gameId: game.id, precisionPos: 0.5 }, game.playStartsAt + 40);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(solo.lives).toBe(4);
    expect(solo.mysteryOutcome).toBe('win');
  });

  it('offers a Mystery Game only when the player is alone on the hex', () => {
    const { room, solo } = offerSoloGame(31);
    expect(room.syncFor(solo.id, false).private?.prompt.type).toBe('mystery');
    expect(room.syncFor(solo.id, false).private?.prompt.message).toMatch(/win/i);

    const contested = makeRoom(3, 33);
    readyAll(contested);
    contested.placePlayer(contested.players[0]!.id, 0, 0);
    contested.placePlayer(contested.players[1]!.id, 0, 0);
    contested.placePlayer(contested.players[2]!.id, 1, 0);
    stayAll(contested);
    expect(contested.players[0]!.mysteryOffered).toBe(false);
    expect(contested.players[1]!.mysteryOffered).toBe(false);
    expect(contested.syncFor(contested.players[0]!.id, false).private?.prompt.type).not.toBe('mystery');
  });

  it('starts a playable Mystery Game against the computer or a target threshold', () => {
    const vsAi = forceMysteryKind('tic_tac_toe', 50);
    expect(vsAi.game.vsComputer).toBe(true);
    expect(vsAi.game.ticTacToe?.marks.computer).toBeTruthy();
    expect(mysteryWinCondition('tic_tac_toe', 'Wood')).toMatch(/Beat the bot/);

    const target = forceMysteryKind('hex_tap', 70);
    expect(target.game.mode).toBe('solo');
    expect(mysteryWinCondition('card_higher_lower', 'Iron')).toMatch(/3 correct in a row/);
  });

  it('awards the hex resource after winning a Mystery Game vs AI', () => {
    const { room, solo, game } = forceMysteryKind('tic_tac_toe', 90);
    solo.mysteryReward = 'wood';
    const before = solo.resources.wood;
    game.ticTacToe!.winnerId = solo.id;
    game.results[solo.id] = 1;
    game.submitted[solo.id] = true;
    solo.miniGameSubmitted = true;
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(solo.resources.wood).toBe(before + 2);
    expect(solo.lives).toBe(3);
    expect(solo.mysteryOutcome).toBe('win');
  });

  it('awards the hex resource after beating a target threshold', () => {
    const { room, solo, game } = forceMysteryKind('precision', 110);
    const hex = room.map.find((item) => item.q === solo.q && item.r === solo.r)!;
    hex.tile = 'iron';
    solo.mysteryReward = 'iron';
    const before = solo.resources.iron;
    room.submitMinigame(solo.id, { gameId: game.id, precisionPos: 0.5 }, game.playStartsAt + 40);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(solo.resources.iron).toBe(before + 2);
    expect(solo.lives).toBe(3);
  });

  it('gives no reward and no life penalty after a Mystery Game loss', () => {
    const { room, solo, game } = forceMysteryKind('precision', 130);
    const before = resourceTotal(solo);
    room.submitMinigame(solo.id, { gameId: game.id, precisionPos: 0.01 }, game.playStartsAt + 40);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(20_000);
    expect(resourceTotal(solo)).toBe(before + 1);
    expect(solo.lives).toBe(3);
    expect(solo.mysteryOutcome).toBe('lose');
  });

  it('skips safely, leaves the hex Mystery Game available, and clears the prompt', () => {
    const { room, solo } = offerSoloGame(31);
    const hex = room.map.find((item) => item.q === solo.q && item.r === solo.r)!;
    const before = resourceTotal(solo);
    room.submitMystery(solo.id, 'skip');
    expect(solo.mysteryChoice).toBe('skip');
    expect(solo.mysteryOutcome).toBe('skip');
    expect(hexMysteryAvailable(hex, room.round)).toBe(true);
    skipSolos(room);
    expect(room.phase).not.toBe('REVEAL_AND_BOX');
    expect(room.syncFor(solo.id, false).private?.prompt.type).not.toBe('mystery');
    resolveEncountersPeacefully(room);
    expect(room.miniGames.some((game) => game.mode === 'solo' && game.playerIds.includes(solo.id))).toBe(false);
    finishMinigamesWithScores(room, {});
    expect(resourceTotal(solo)).toBe(before + 1);
    expect(solo.lives).toBe(3);
    expect(room.lastSummary.some((event) => event.text === `${solo.name} skipped the Mystery Game.`)).toBe(true);
    expect(room.syncFor(solo.id, false).private?.prompt.type).not.toBe('mystery');
  });

  it('regenerates a played hex Mystery Game on round R+3', () => {
    const { room, solo } = offerSoloGame(41);
    const hex = room.map.find((item) => item.q === solo.q && item.r === solo.r)!;
    expect(hexMysteryAvailable(hex, 1)).toBe(true);
    room.submitMystery(solo.id, 'play');
    expect(hex.mysteryAvailableAtRound).toBe(4);
    expect(hexMysteryAvailable(hex, 2)).toBe(false);
    expect(hexMysteryAvailable(hex, 3)).toBe(false);
    expect(hexMysteryAvailable(hex, 4)).toBe(true);

    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    readyAll(room, 8_000);
    keepApartHexes(room);
    placeApart(room);
    stayAll(room, 9_000);
    expect(room.round).toBe(2);
    expect(solo.mysteryOffered).toBe(false);

    skipSolos(room, 10_000);
    resolveEncountersPeacefully(room, 11_000);
    finishMinigamesWithScores(room, {});
    finishSummary(room, 12_000);
    readyAll(room, 13_000);
    keepApartHexes(room);
    placeApart(room);
    stayAll(room, 14_000);
    expect(room.round).toBe(3);
    expect(solo.mysteryOffered).toBe(false);

    skipSolos(room, 15_000);
    resolveEncountersPeacefully(room, 16_000);
    finishMinigamesWithScores(room, {});
    finishSummary(room, 17_000);
    readyAll(room, 18_000);
    keepApartHexes(room);
    placeApart(room);
    stayAll(room, 19_000);
    expect(room.round).toBe(4);
    expect(solo.mysteryOffered).toBe(true);
  });

  it('clears Mystery Game state on timeout, phase change, and elimination', () => {
    const timeout = offerSoloGame(51);
    timeout.room.expirePhase(20_000);
    expect(timeout.solo.mysteryOutcome).toBe('skip');
    expect(timeout.room.phase).not.toBe('REVEAL_AND_BOX');
    expect(timeout.room.syncFor(timeout.solo.id, false).private?.prompt.type).not.toBe('mystery');

    const eliminated = offerSoloGame(61);
    eliminated.solo.isAlive = false;
    eliminated.solo.lives = 0;
    const priv = eliminated.room.syncFor(eliminated.solo.id, false).private;
    expect(priv?.prompt.type).toBe('spectate');
    expect(priv?.mysteryChoice).toBeNull();
    expect(priv?.mysteryOutcome).toBeNull();
    expect(priv?.mysteryKind).toBeNull();

    const nextRound = offerSoloGame(71);
    nextRound.room.submitMystery(nextRound.solo.id, 'skip');
    skipSolos(nextRound.room);
    resolveEncountersPeacefully(nextRound.room);
    finishMinigamesWithScores(nextRound.room, {});
    finishSummary(nextRound.room);
    expect(nextRound.room.players.every((player) => player.mysteryOutcome == null || nextRound.room.phase === 'NEXT_ROUND_READY' || nextRound.room.phase === 'MOVEMENT')).toBe(true);
  });

  it('keeps the first Play or Skip choice and snapshots reconnect state', () => {
    const { room, solo } = offerSoloGame(31);
    room.submitMystery(solo.id, 'play');
    room.submitMystery(solo.id, 'skip');
    expect(solo.mysteryChoice).toBe('play');
    expect(solo.mysteryOutcome).toBe('play');
    const snap = room.toSnapshot();
    const restored = GameRoom.fromSnapshot(snap, 1);
    expect(restored.players[0]?.mysteryChoice).toBe('play');
    expect(restored.map.find((hex) => hex.q === solo.q && hex.r === solo.r)?.mysteryAvailableAtRound).toBe(4);
  });

  it('marks available Mystery Games on the public map', () => {
    const room = makeRoom(3, 12);
    readyAll(room);
    expect(room.toPublicState().map.filter((hex) => !hex.collapsed).every((hex) => hex.mysteryAvailable)).toBe(true);
    const hex = room.map.find((item) => item.q === 0 && item.r === 0)!;
    consumeHexMystery(hex, 1);
    expect(room.toPublicState().map.find((item) => item.q === 0 && item.r === 0)?.mysteryAvailable).toBe(false);
  });
});
