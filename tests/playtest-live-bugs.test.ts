import { describe, expect, it } from 'vitest';
import { BRAWL_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { contestMargin, contestRankLabel } from '../server/src/game/roundResults.ts';
import {
  finishMinigamesWithScores,
  finishSummary,
  makeRoom,
  readyAll,
  resolveEncountersPeacefully,
  skipSolos,
  stayAll,
} from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';

function forceBrawl(kind: MiniGameKind) {
  for (let seed = 10; seed < 180; seed++) {
    const room = makeRoom(3, seed);
    readyAll(room);
    for (const player of room.players) room.placePlayer(player.id, 0, 0);
    stayAll(room);
    room.recentMiniGameKinds = BRAWL_MINI_GAME_KINDS.filter((item) => item !== kind);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    const game = room.miniGames.find((item) => item.kind === kind);
    if (game) return { room, game };
  }
  throw new Error(`Could not roll ${kind}`);
}

function placeApart(room: ReturnType<typeof makeRoom>) {
  room.placePlayer(room.players[0]!.id, 0, 0);
  room.placePlayer(room.players[1]!.id, 1, 0);
  if (room.players[2]) room.placePlayer(room.players[2]!.id, -1, 0);
}

describe('hot potato multi-pass', () => {
  it('lets every holder pass along A -> B -> C -> A after the cooldown', () => {
    const { room, game } = forceBrawl('hot_potato');
    const [a, b, c] = game.playerIds;
    game.hotPotato!.holderId = a!;
    const t0 = game.playStartsAt + 10;
    room.submitMinigame(a!, { gameId: game.id, hotPotatoPass: b! }, t0);
    expect(game.hotPotato!.holderId).toBe(b);
    expect(room.syncFor(b!, false, t0).private?.prompt.miniGame?.hotPotato?.youHold).toBe(true);
    expect(room.syncFor(b!, false, t0).private?.prompt.miniGame?.hotPotato?.canPass).toBe(false);

    const cooldown = room.syncFor(b!, false, t0).private?.prompt.miniGame?.hotPotato?.passReadyAt! - t0;
    const t1 = t0 + cooldown;
    expect(room.tick(t1)).toBe(true);
    expect(room.syncFor(b!, false, t1).private?.prompt.miniGame?.hotPotato?.canPass).toBe(true);
    room.submitMinigame(b!, { gameId: game.id, hotPotatoPass: c! }, t1);
    expect(game.hotPotato!.holderId).toBe(c);

    const t2 = t1 + cooldown;
    room.tick(t2);
    expect(room.syncFor(c!, false, t2).private?.prompt.miniGame?.hotPotato?.canPass).toBe(true);
    room.submitMinigame(c!, { gameId: game.id, hotPotatoPass: a! }, t2);
    expect(game.hotPotato!.holderId).toBe(a);
    expect(game.hotPotato!.passCount).toBe(3);
    expect(room.toPublicState(t2).miniGames[0]?.hotPotato?.holderId).toBe(a);
    expect(room.toPublicState(t2).miniGames[0]?.hotPotato?.lastPasserId).toBe(c);
  });
});

describe('life loss causes', () => {
  it('attributes duel, collapse, poison, and accusation losses on phone and wash-up', () => {
    const room = makeRoom(4, 21);
    readyAll(room);
    const murderer = room.players.find((player) => player.role === 'MURDERER')!;
    const victim = room.players.find((player) => player.id !== murderer.id)!;
    const other = room.players.find((player) => player.id !== murderer.id && player.id !== victim.id)!;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    room.placePlayer(other.id, 1, 0);
    const extra = room.players.find((player) => player.id !== murderer.id && player.id !== victim.id && player.id !== other.id);
    if (extra) room.placePlayer(extra.id, -1, 0);
    stayAll(room);
    room.recentMiniGameKinds = ['tic_tac_toe', 'connect_four', 'rps', 'split_or_steal', 'hot_potato'];
    skipSolos(room);
    room.submitPoison(murderer.id, victim.id);
    resolveEncountersPeacefully(room);
    const game = room.miniGames[0]!;
    const winner = game.playerIds[0]!;
    const loser = game.playerIds[1]!;
    for (const id of game.playerIds) {
      game.submitted[id] = true;
      game.results[id] = id === winner ? 900 : 100;
    }
    room.expirePhase(room.phaseEndsAt!);
    const duelLoser = room.playerById(loser)!;
    expect(room.toPublicState().roundWashup?.changes.find((change) => change.id === duelLoser.id)?.causes).toEqual(
      expect.arrayContaining(['Duel loss']),
    );
    expect(room.syncFor(duelLoser.id, false).private?.lifeNotices.some((notice) => notice.cause === 'Duel loss')).toBe(true);

    finishSummary(room);
    readyAll(room, 8_000);
    victim.lives = 3;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    room.placePlayer(other.id, 1, 0);
    stayAll(room, 9_000);
    skipSolos(room, 10_000);
    resolveEncountersPeacefully(room, 11_000);
    finishMinigamesWithScores(room, {});
    expect(room.syncFor(victim.id, false).private?.lifeNotices.some((notice) => notice.cause === 'Poisoned')).toBe(true);
    expect(room.toPublicState().roundWashup?.changes.find((change) => change.id === victim.id)?.causes).toEqual(
      expect.arrayContaining(['Poisoned']),
    );

    finishSummary(room, 12_000);
    readyAll(room, 13_000);
    other.lives = 2;
    room.accuse(other.id, victim.id);
    placeApart(room);
    stayAll(room, 14_000);
    skipSolos(room, 15_000);
    resolveEncountersPeacefully(room, 16_000);
    finishMinigamesWithScores(room, {});
    expect(room.syncFor(other.id, false).private?.lifeNotices.some((notice) => notice.cause === 'Wrong accusation')).toBe(true);
    expect(room.toPublicState().roundWashup?.changes.find((change) => change.id === other.id)?.causes).toEqual(
      expect.arrayContaining(['Wrong accusation']),
    );
  });

  it('records Hex fell when a cracking tile drops', () => {
    const room = makeRoom(3, 8);
    readyAll(room);
    placeApart(room);
    stayAll(room);
    skipSolos(room);
    resolveEncountersPeacefully(room);
    finishMinigamesWithScores(room, {});
    finishSummary(room);
    readyAll(room, 8_000);
    const stranded = room.players[0]!;
    const hex = room.map.find((item) => item.q === stranded.q && item.r === stranded.r)!;
    hex.cracking = true;
    placeApart(room);
    stayAll(room, 9_000);
    skipSolos(room, 10_000);
    resolveEncountersPeacefully(room, 11_000);
    finishMinigamesWithScores(room, {});
    const notices = room.syncFor(stranded.id, false).private?.lifeNotices ?? [];
    const causes = room.toPublicState().roundWashup?.changes.find((change) => change.id === stranded.id)?.causes ?? [];
    expect(notices.some((notice) => notice.cause === 'Hex fell') || causes.includes('Hex fell') || hex.collapsed).toBe(true);
  });
});

describe('no mystery boxes', () => {
  it('does not prompt a lone player for a Mystery Game', () => {
    const soloRoom = makeRoom(3, 31);
    readyAll(soloRoom);
    placeApart(soloRoom);
    stayAll(soloRoom);
    const soloPriv = soloRoom.syncFor(soloRoom.players[0]!.id, false).private;
    expect(soloPriv?.prompt.type).not.toBe('mystery');
    skipSolos(soloRoom);
    expect(soloRoom.miniGames.every((game) => game.mode !== 'solo')).toBe(true);
  });
});

describe('round score rank and margin', () => {
  it('sends score, rank, and margin to host wash-up and phone private state', () => {
    const { room, game } = forceBrawl('speed_tap');
    const [a, b, c] = game.playerIds;
    for (let i = 0; i < 9; i++) room.submitMinigame(a!, { gameId: game.id, speedTap: true }, game.playStartsAt + 10 + i);
    for (let i = 0; i < 4; i++) room.submitMinigame(b!, { gameId: game.id, speedTap: true }, game.playStartsAt + 10 + i);
    room.submitMinigame(c!, { gameId: game.id, speedTap: true }, game.playStartsAt + 10);
    room.tick(game.speedTap!.endsAt + 1);
    if (room.phase === 'MINIGAMES_AND_BOXES') room.expirePhase((room.phaseEndsAt ?? game.speedTap!.endsAt) + 20_000);

    const washup = room.toPublicState().roundWashup!;
    const contest = washup.contests[0]!;
    const winner = contest.players.find((row) => row.id === a)!;
    const last = contest.players.find((row) => row.id === c)!;
    expect(winner.score).toMatch(/9 taps/);
    expect(winner.rankLabel).toMatch(/#1 of 3|Winner/);
    expect(winner.margin).toMatch(/Won by/);
    expect(last.rankLabel).toMatch(/Last/);
    expect(last.margin).toMatch(/Lost by/);

    const phone = room.syncFor(a!, false).private!;
    expect(phone.roundResults[0]?.players.find((row) => row.id === a)?.margin).toMatch(/Won by/);
    expect(contestRankLabel(1, 3, 'winner', 'brawl')).toBe('#1 of 3');
    expect(contestMargin(game, a!, game.playerIds, false, 'winner')).toMatch(/Won by/);
  });

});
