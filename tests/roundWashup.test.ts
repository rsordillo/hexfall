import { describe, expect, it } from 'vitest';
import { GameRoom } from '../server/src/game/stateMachine.ts';
import { DUEL_MINI_GAME_KINDS, FFA_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { makeRoom, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

function openGroupContest(kind: 'precision' | 'speed_tap' = 'precision') {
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
  it('ranks a Brawl by precision and treats a no-show as last', () => {
    const { room, game } = openGroupContest('precision');
    const [a, b, c, away] = room.players;
    room.submitMinigame(a!.id, { gameId: game.id, precisionPos: 0.5 }, game.startedAt + 1);
    expect(room.toPublicState().roundWashup).toBeNull();
    room.submitMinigame(b!.id, { gameId: game.id, precisionPos: 0.5 }, game.startedAt + 2);
    room.submitMinigame(c!.id, { gameId: game.id, precisionPos: 0.1 }, game.startedAt + 3);
    room.expirePhase(room.phaseEndsAt!);

    const washup = room.toPublicState().roundWashup!;
    expect(room.phaseEndsAt).toBeGreaterThan(Date.now());
    const [contest] = washup.contests;
    expect(contest?.mode === 'brawl' || contest?.mode === 'ffa').toBe(true);
    expect(contest?.players.map(({ id, rank, noShow, outcome }) => ({ id, rank, noShow, outcome }))).toEqual([
      { id: a!.id, rank: 1, noShow: false, outcome: 'winner' },
      { id: b!.id, rank: 1, noShow: false, outcome: 'winner' },
      { id: c!.id, rank: 3, noShow: false, outcome: 'safe' },
      { id: away!.id, rank: null, noShow: true, outcome: 'loser' },
    ]);
    expect(washup.changes).toContainEqual({ id: away!.id, livesLost: 1, livesGained: 0, shieldsUsed: 0, causes: ['Missed game'] });
    expect(GameRoom.fromSnapshot(room.toSnapshot(), 1).toPublicState().roundWashup).toEqual(washup);
    room.continueRound(room.round);
    expect(room.toPublicState().roundWashup).toBeNull();
  });

  it('does not damage a tied last place in a normal Brawl contest', () => {
    const { room, game } = openGroupContest('precision');
    for (const [index, player] of room.players.entries()) {
      room.submitMinigame(player.id, { gameId: game.id, precisionPos: index < 2 ? 0.5 : 0.1 }, game.startedAt + index);
    }
    const washup = room.toPublicState().roundWashup!;
    expect(washup.contests[0]?.players.map(({ rank, outcome }) => [rank, outcome])).toEqual([
      [1, 'winner'], [1, 'winner'], [3, 'tie'], [3, 'tie'],
    ]);
    expect(washup.changes).toEqual([]);
  });

  it('ranks equal precision scores together regardless of arrival order', () => {
    const { room, game } = openGroupContest('precision');
    for (const [index, player] of room.players.entries()) {
      room.submitMinigame(player.id, { gameId: game.id, precisionPos: 0.5 }, game.startedAt + index);
    }
    const washup = room.toPublicState().roundWashup!;
    expect(washup.contests[0]?.players.map(({ rank, outcome }) => [rank, outcome])).toEqual(room.players.map(() => [1, 'tie']));
    expect(washup.changes).toEqual([]);
  });

  it('does not pick quiz games for a Brawl wash-up', () => {
    const { room, game } = openGroupContest('precision');
    expect(['trivia', 'estimate', 'math']).not.toContain(game.kind);
    room.expirePhase(room.phaseEndsAt!);
    expect(room.toPublicState().roundWashup!.contests[0]?.kind).toBe('precision');
  });

  it('does not damage the only contestant still alive after the others are eliminated', () => {
    const { room } = openGroupContest('precision');
    const [survivor, ...fallen] = room.players;
    for (const player of fallen) {
      player.lives = 0;
      player.isAlive = false;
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

  it('shows Brawl scores in the wash-up without quiz answer keys', () => {
    const { room, game } = openGroupContest('precision');
    const [first, second] = room.players;
    room.submitMinigame(first!.id, { gameId: game.id, precisionPos: 0.5 }, game.startedAt + 200);
    room.submitMinigame(second!.id, { gameId: game.id, precisionPos: 0.2 }, game.startedAt + 200);
    expect(room.toPublicState().roundWashup).toBeNull();
    room.expirePhase(room.phaseEndsAt!);
    const [contest] = room.toPublicState().roundWashup!.contests;
    expect(contest?.answers).toEqual([]);
    expect(contest?.players.find((row) => row.id === first!.id)?.score).toContain('accuracy');
  });

  it('recaps a round with no contests, including life and tile changes but not who accused whom', () => {
    const room = makeRoom(4, 5);
    readyAll(room);
    const murderer = room.players.find((p) => p.id === room.murdererId)!;
    const [accuser, other] = room.players.filter((p) => p.id !== murderer.id);
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(accuser!.id, 1, 0);
    room.placePlayer(other!.id, 0, 1);
    const extra = room.players.find((p) => p.id !== murderer.id && p.id !== accuser!.id && p.id !== other!.id);
    if (extra) room.placePlayer(extra.id, -1, 0);
    const cracked = room.map.find((hex) => hex.q === 0 && hex.r === 1)!;
    cracked.cracking = true;
    accuser!.resources = { wood: 1, food: 2, iron: 1 };
    room.craft(accuser!.id, 'medkit');
    room.accuse(accuser!.id, murderer.id);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    if (room.phase === 'MINIGAMES_AND_BOXES') {
      for (const game of room.miniGames) {
        for (const id of game.playerIds) {
          game.submitted[id] = true;
          game.results[id] = 1000;
          if (game.kind === 'memory') game.memoryCorrect[id] = (game.memorySequences[id] ?? game.memorySequence).length;
        }
      }
    }
    room.expirePhase(room.phaseEndsAt!);

    const state = room.toPublicState();
    expect(state.roundWashup?.contests.length).toBe(0);
    expect(state.roundWashup?.collapsed).toEqual([state.map.find((hex) => hex.q === 0 && hex.r === 1)?.label]);
    expect(state.roundWashup?.changes).toContainEqual({ id: accuser!.id, livesLost: 0, livesGained: 1, shieldsUsed: 0, causes: [] });
    expect(state.lastSummary.map((event) => event.text).join(' ')).not.toMatch(/accus|murderer/i);
    const host = room.syncFor(null, true).public;
    const phone = room.syncFor(other!.id, false).public;
    for (const view of [host, phone]) {
      expect(view.lastSummary.every((event) => event.kind !== 'accusation' && !/accus|murderer/i.test(event.text))).toBe(true);
    }
    expect(phone.roundWashup).toBeNull();
    expect(room.syncFor(murderer.id, false).private?.lifeNotices.some((notice) => notice.cause === 'Accused')).toBe(true);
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
    room.players[0]!.lives = 3;
    room.players[0]!.resources = { wood: 1, food: 2, iron: 1 };
    room.craft(room.players[0]!.id, 'medkit');
    expect(room.players[0]!.lives).toBe(3);
    expect(room.players[0]!.pendingExtraLives).toBe(1);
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
    expect(active.toPublicState().roundWashup?.changes.every((row) => row.livesLost === 2 || (row.shieldsUsed === 1 && row.livesLost === 1))).toBe(true);
    for (let i = 0; i < 24 && !active.winnerId; i++) {
      active.continueRound(active.round);
      if (active.phase === 'NEXT_ROUND_READY') readyAll(active);
      expect(active.phase).toBe('MINIGAMES_AND_BOXES');
      active.expirePhase(active.phaseEndsAt!);
    }
    expect(active.living()).toHaveLength(1);
    expect(active.winnerId).toBe(active.living()[0]!.id);
    expect(active.phase).toBe('GAME_OVER');
    expect(active.phaseEndsAt).toBeNull();
    active.skipTimer();
    expect(active.phase).toBe('GAME_OVER');
  });
});
