import { describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { BRAWL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { speedTieBreakNote, usesSpeedTieBreak } from '../shared/gameRules.ts';
import type { MiniGameKind } from '../shared/types.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';

function pacedLobby(playerCount = 3, seed = 21) {
  const room = new GameRoom({ roomCode: 'RDYU', seed, timerScale: 1, presentationPacing: true });
  const names = ['Alex', 'Blair', 'Casey', 'Drew'];
  for (let i = 0; i < playerCount; i++) {
    const player = room.addPlayer(names[i]!, { type: 'emoji', value: '🦊' }, '19-35');
    room.completeOnboarding(player.id);
  }
  return room;
}

function forceBrawl(kind: MiniGameKind, playerCount = 3) {
  for (let seed = 10; seed < 220; seed++) {
    const room = makeRoom(playerCount, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== kind);
    skipSolos(room);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(20_000);
    const game = room.miniGames.find((item) => item.kind === kind);
    if (game) return { room, game };
  }
  throw new Error(`Could not roll ${kind} brawl`);
}

function loneTrio(seed = 44) {
  const room = makeRoom(3, seed);
  readyAll(room);
  room.placePlayer(room.players[0]!.id, 0, 0);
  room.placePlayer(room.players[1]!.id, 1, 0);
  room.placePlayer(room.players[2]!.id, -1, 0);
  stayAll(room);
  skipSolos(room);
  return room;
}

function tapMemory(room: GameRoom, playerId: string, gameId: string, sequence: number[], now: number, succeed: boolean, elapsedMs = 800) {
  const taps = succeed ? sequence : [(sequence[0]! + 1) % 9];
  taps.forEach((tap, index) => {
    room.submitMinigame(playerId, { gameId, memoryTap: tap, elapsedMs: elapsedMs + index * 40 }, now + index);
  });
}

describe('ready gates advance immediately', () => {
  it('starts the match when every lobby player is ready', () => {
    const room = pacedLobby();
    for (const player of room.players) room.markReady(player.id, 11_000);
    expect(room.phase).toBe('ROLE_REVEAL');
  });

  it('leaves role reveal as soon as every living player is ready', () => {
    const room = pacedLobby();
    room.startGame(1_000);
    expect(room.phase).toBe('ROLE_REVEAL');
    room.markReady(room.players[0]!.id, 1_100);
    room.markReady(room.players[1]!.id, 1_200);
    expect(room.phase).toBe('ROLE_REVEAL');
    room.markReady(room.players[2]!.id, 1_300);
    expect(room.phase).toBe('ROLE_REVEAL');
    expect(room.allReadyCountdown).toBe(true);
    room.expirePhase(1_300 + 5_000);
    expect(room.phase).toBe('MOVEMENT');
  });

  it('starts a 5s countdown once every living player is ready', () => {
    const room = pacedLobby();
    room.startGame(1_000);
    readyAll(room, 1_100);
    expect(room.phase).toBe('MOVEMENT');
    stayAll(room, 2_000);
    skipSolos(room, 3_000);
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(20_000);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(room.phaseEndsAt ?? 40_000);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
    if (room.phaseEndsAt == null) room.continueRound(room.round, 50_000);
    else room.expirePhase(50_000);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    const endsAt = room.phaseEndsAt!;
    room.markReady(room.players[0]!.id, 50_100);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    for (const player of room.living()) room.markReady(player.id, 50_200);
    expect(room.phase).toBe('NEXT_ROUND_READY');
    expect(room.allReadyCountdown).toBe(true);
    expect(room.phaseEndsAt).toBe(50_200 + 5_000);
    expect(endsAt).toBeGreaterThan(50_200);
    room.expirePhase(50_200 + 5_000);
    expect(room.phase).toBe('MOVEMENT');
  });
});

describe('speed tie-break copy', () => {
  it('publishes a speed note only for games whose server scoring uses lock-in speed', () => {
    expect(speedTieBreakNote('memory', 'brawl')).toBe('If everyone finishes the pattern, slowest to lock in still loses.');
    expect(speedTieBreakNote('trivia', '1v1')).toBe('If everyone is right, slowest to lock in still loses.');
    expect(speedTieBreakNote('guess_nearest', 'brawl')).toBe('If guesses are equally close, slowest to lock in still loses.');
    expect(speedTieBreakNote('card_higher_lower', 'brawl')).toBe('If scores tie, slowest to lock in still loses.');
    expect(speedTieBreakNote('hex_tap', 'brawl')).toBeNull();
    expect(speedTieBreakNote('hot_potato', 'brawl')).toBeNull();
    expect(speedTieBreakNote('precision', 'brawl')).toBeNull();
    expect(speedTieBreakNote('memory', 'solo')).toBeNull();
    expect(usesSpeedTieBreak('memory')).toBe(true);
    expect(usesSpeedTieBreak('speed_tap')).toBe(false);

    const { room, game } = forceBrawl('memory');
    const prompt = room.syncFor(game.playerIds[0]!, false).private?.prompt.miniGame;
    const pub = room.toPublicState().miniGames.find((item) => item.id === game.id);
    expect(prompt?.speedNote).toBe(speedTieBreakNote('memory', game.mode));
    expect(pub?.speedNote).toBe(speedTieBreakNote('memory', game.mode));

    const precision = forceBrawl('precision');
    expect(precision.room.syncFor(precision.game.playerIds[0]!, false).private?.prompt.miniGame?.speedNote ?? null).toBeNull();
    expect(precision.room.toPublicState().miniGames[0]?.speedNote ?? null).toBeNull();
  });
});

describe('brawl multi-loser resolution', () => {
  it('takes a life from every wrong Memory Flash player', () => {
    const { room, game } = forceBrawl('memory', 4);
    const [right, wrongA, wrongB, alsoRight] = game.playerIds;
    const livesBefore = Object.fromEntries(room.players.map((player) => [player.id, player.lives]));
    tapMemory(room, right!, game.id, game.memorySequences[right!] ?? game.memorySequence, game.playStartsAt + 200, true, 400);
    tapMemory(room, alsoRight!, game.id, game.memorySequences[alsoRight!] ?? game.memorySequence, game.playStartsAt + 800, true, 900);
    tapMemory(room, wrongA!, game.id, game.memorySequences[wrongA!] ?? game.memorySequence, game.playStartsAt + 300, false, 350);
    tapMemory(room, wrongB!, game.id, game.memorySequences[wrongB!] ?? game.memorySequence, game.playStartsAt + 500, false, 700);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(game.playStartsAt + 20_000);
    const washup = room.toPublicState().roundWashup!;
    const contest = washup.contests.find((item) => item.id === game.id)!;
    expect(contest.players.filter((row) => row.outcome === 'loser').map((row) => row.id).sort()).toEqual([wrongA, wrongB].sort());
    expect(room.playerById(wrongA!)!.lives).toBe(livesBefore[wrongA!]! - 1);
    expect(room.playerById(wrongB!)!.lives).toBe(livesBefore[wrongB!]! - 1);
    expect(room.playerById(right!)!.lives).toBe(livesBefore[right!]);
    expect(room.playerById(alsoRight!)!.lives).toBe(livesBefore[alsoRight!]);
    expect(washup.changes.filter((change) => change.livesLost > 0).map((change) => change.id).sort()).toEqual([wrongA, wrongB].sort());
  });

  it('lets the slowest correct Memory Flash player lose when everyone finishes', () => {
    const { room, game } = forceBrawl('memory', 3);
    const [fast, mid, slow] = game.playerIds;
    tapMemory(room, fast!, game.id, game.memorySequences[fast!] ?? game.memorySequence, game.playStartsAt + 200, true, 400);
    tapMemory(room, mid!, game.id, game.memorySequences[mid!] ?? game.memorySequence, game.playStartsAt + 500, true, 700);
    tapMemory(room, slow!, game.id, game.memorySequences[slow!] ?? game.memorySequence, game.playStartsAt + 900, true, 1200);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase(game.playStartsAt + 20_000);
    const contest = room.toPublicState().roundWashup!.contests.find((item) => item.id === game.id)!;
    expect(contest.players.find((row) => row.id === slow)?.outcome).toBe('loser');
    expect(contest.players.filter((row) => row.outcome === 'loser')).toHaveLength(1);
    expect(room.playerById(slow!)!.lives).toBe(2);
    expect(room.playerById(fast!)!.lives).toBe(3);
  });
});

describe('duel accept flow', () => {
  it('hides outgoing challenges after a player accepts an incoming duel', () => {
    const room = loneTrio(47);
    const [alex, blair, casey] = room.players;
    room.requestDuel(alex!.id, blair!.id);
    expect(room.syncFor(alex!.id, false).private?.prompt.type).toBe('wait');
    expect(room.syncFor(alex!.id, false).private?.prompt.message).toBe('Waiting for a duel answer');
    expect(room.syncFor(blair!.id, false).private?.prompt.type).toBe('duel_challenge');
    room.respondDuel(blair!.id, true);
    expect(room.syncFor(blair!.id, false).private?.prompt).toEqual({ type: 'wait', message: 'Duel starting' });
    expect(room.syncFor(alex!.id, false).private?.prompt).toEqual({ type: 'wait', message: 'Duel starting' });
    expect(() => room.requestDuel(blair!.id, casey!.id)).toThrow(/already in a duel/);
    expect(() => room.skipDuelRequest(blair!.id)).toThrow(/already in a duel/);
    const caseyPrompt = room.syncFor(casey!.id, false).private?.prompt;
    expect(caseyPrompt?.type).toBe('duel_request');
    expect(caseyPrompt?.duelTargets ?? []).toEqual([]);
  });
});
