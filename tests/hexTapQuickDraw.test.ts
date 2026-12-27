import { describe, expect, it } from 'vitest';
import {
  applyHexTapScore,
  generateHexTapSchedule,
  HEX_TAP_COUNT,
  HEX_TAP_GOLD_HOLD_MS,
  HEX_TAP_MS,
  HEX_TAP_SOLO_PASS,
  hexTapSoloPassed,
  hexTapWinner,
} from '../server/src/game/hexTap.ts';
import { DUEL_MINI_GAME_KINDS, FFA_MINI_GAME_KINDS, SOLO_MINI_GAME_KINDS } from '../server/src/game/miniGameRotation.ts';
import { createRng } from '../server/src/game/rng.ts';
import {
  QUICK_DRAW_DURATION_MS,
  QUICK_DRAW_PENALTY_MS,
  QUICK_DRAW_SOLO_TARGET,
  QUICK_DRAW_SPRINT_MS,
  quickDrawSoloPassed,
  quickDrawUnlockAt,
  quickDrawWinner,
} from '../server/src/game/quickDraw.ts';
import { GAME_RULES } from '../shared/gameRules.ts';
import { mysteryWinCondition } from '../server/src/game/mysteryBox.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';
import type { MiniGameKind } from '../shared/types.ts';

function forceKind(kind: MiniGameKind, mode: 'solo' | 'ffa' | '1v1') {
  for (let seed = 40; seed < 220; seed++) {
    const count = mode === 'solo' ? 3 : mode === 'ffa' ? 3 : 2;
    const room = makeRoom(count, seed);
    readyAll(room);
    if (mode === 'solo') {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 1, 0);
      room.placePlayer(room.players[2]!.id, -1, 0);
      stayAll(room);
      room.recentSoloKinds[room.players[0]!.id] = SOLO_MINI_GAME_KINDS.filter((item) => item !== kind);
      room.players[0]!.mysteryKind = kind;
      room.submitMystery(room.players[0]!.id, 'play');
      skipSolos(room);
    } else if (mode === 'ffa') {
      for (const player of room.players) room.placePlayer(player.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = FFA_MINI_GAME_KINDS.filter((item) => item !== kind);
      skipSolos(room);
    } else {
      room.placePlayer(room.players[0]!.id, 0, 0);
      room.placePlayer(room.players[1]!.id, 0, 0);
      stayAll(room);
      room.recentMiniGameKinds = DUEL_MINI_GAME_KINDS.filter((item) => item !== kind);
      skipSolos(room);
      room.submitEncounter(room.players[0]!.id, 'fight');
      room.submitEncounter(room.players[1]!.id, 'fight');
    }
    if (room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(room.murdererId!); } catch { /* optional */ }
      if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
    }
    const game = room.miniGames.find((item) => item.kind === kind);
    if (game) return { room, game };
  }
  throw new Error(`Could not roll ${kind} ${mode}`);
}

describe('hex tap and quick draw', () => {
  it('builds a rapid 10s hex schedule with 20+ gold taps and red decoys', () => {
    const schedule = generateHexTapSchedule(createRng(7));
    const golds = schedule.filter((beat) => beat.kind === 'gold');
    expect(schedule.length).toBeGreaterThanOrEqual(24);
    expect(golds.length).toBeGreaterThanOrEqual(20);
    expect(schedule.every((beat) => beat.hex >= 0 && beat.hex < HEX_TAP_COUNT)).toBe(true);
    expect(schedule.some((beat) => beat.kind === 'bomb')).toBe(true);
    expect(schedule.at(-1)!.endMs).toBeLessThanOrEqual(HEX_TAP_MS);
    expect(golds.every((beat) => beat.endMs - beat.startMs >= HEX_TAP_GOLD_HOLD_MS - 1 || beat.endMs === HEX_TAP_MS)).toBe(true);
    expect(HEX_TAP_GOLD_HOLD_MS).toBeLessThan(700);
    expect(applyHexTapScore(3, 'gold')).toBe(4);
    expect(applyHexTapScore(3, 'bomb')).toBe(2);
    expect(applyHexTapScore(0, 'bomb')).toBe(-1);
    expect(hexTapWinner({ a: 7, b: 7 }, ['a', 'b'])).toBeNull();
    expect(hexTapWinner({ a: 18, b: 11 }, ['a', 'b'])).toBe('a');
    expect(hexTapSoloPassed(HEX_TAP_SOLO_PASS)).toBe(true);
    expect(hexTapSoloPassed(HEX_TAP_SOLO_PASS - 1)).toBe(false);
    expect(GAME_RULES.hex_tap).toBe('Tap lit hexes = +1\nRed decoy hexes = -1\nHighest score wins');
    expect(mysteryWinCondition('hex_tap', 'Wood')).toContain('Tap lit hexes = +1');
    expect(mysteryWinCondition('hex_tap', 'Wood')).toContain('Red decoy hexes = -1');
    expect(mysteryWinCondition('hex_tap', 'Wood')).toContain(`Hit ${HEX_TAP_SOLO_PASS}`);
  });

  it('scores Hex Tap gold and bombs for solo and FFA', () => {
    const solo = forceKind('hex_tap', 'solo');
    const gold = solo.game.hexTap!.schedule.find((beat) => beat.kind === 'gold')!;
    solo.room.submitMinigame(solo.room.players[0]!.id, {
      gameId: solo.game.id,
      hexTap: gold.hex,
      elapsedMs: gold.startMs + 20,
    }, solo.game.startedAt + gold.startMs + 20);
    expect(solo.game.hexTap!.scores[solo.room.players[0]!.id]).toBe(1);
    solo.room.submitMinigame(solo.room.players[0]!.id, { gameId: solo.game.id, hexTapDone: true }, solo.game.startedAt + 10_000);
    expect(solo.game.submitted[solo.room.players[0]!.id]).toBe(true);

    const ffa = forceKind('hex_tap', 'ffa');
    const bomb = ffa.game.hexTap!.schedule.find((beat) => beat.kind === 'bomb')!;
    ffa.room.submitMinigame(ffa.room.players[0]!.id, {
      gameId: ffa.game.id,
      hexTap: bomb.hex,
      elapsedMs: bomb.startMs + 10,
    }, ffa.game.startedAt + bomb.startMs + 10);
    expect(ffa.game.hexTap!.scores[ffa.room.players[0]!.id]).toBe(-1);
  });

  it('lets a fast Hex Tap player score 20+ and subtracts 1 for a red decoy', () => {
    const solo = forceKind('hex_tap', 'solo');
    const player = solo.room.players[0]!;
    const golds = solo.game.hexTap!.schedule.filter((beat) => beat.kind === 'gold');
    expect(golds.length).toBeGreaterThanOrEqual(20);
    for (const gold of golds.slice(0, 20)) {
      solo.room.submitMinigame(player.id, {
        gameId: solo.game.id,
        hexTap: gold.hex,
        elapsedMs: gold.startMs + 20,
      }, solo.game.playStartsAt + gold.startMs + 20);
    }
    expect(solo.game.hexTap!.scores[player.id]).toBe(20);
    const bomb = solo.game.hexTap!.schedule.find((beat) => beat.kind === 'bomb')!;
    solo.room.submitMinigame(player.id, {
      gameId: solo.game.id,
      hexTap: bomb.hex,
      elapsedMs: bomb.startMs + 10,
    }, solo.game.playStartsAt + bomb.startMs + 10);
    expect(solo.game.hexTap!.scores[player.id]).toBe(19);
  });

  it('treats equal Hex Tap scores as a Draw on Host wash-up, phones, feed, and lives', () => {
    const duel = forceKind('hex_tap', '1v1');
    const [a, b] = duel.game.playerIds;
    const golds = duel.game.hexTap!.schedule.filter((beat) => beat.kind === 'gold').slice(0, 8);
    for (const gold of golds) {
      duel.room.submitMinigame(a!, { gameId: duel.game.id, hexTap: gold.hex, elapsedMs: gold.startMs + 15 }, duel.game.playStartsAt + gold.startMs + 15);
      duel.room.submitMinigame(b!, { gameId: duel.game.id, hexTap: gold.hex, elapsedMs: gold.startMs + 18 }, duel.game.playStartsAt + gold.startMs + 18);
    }
    expect(duel.game.hexTap!.scores[a!]).toBe(duel.game.hexTap!.scores[b!]);
    const lives = Object.fromEntries(duel.room.players.map((player) => [player.id, player.lives]));
    duel.room.submitMinigame(a!, { gameId: duel.game.id, hexTapDone: true }, duel.game.playStartsAt + 10_000);
    duel.room.submitMinigame(b!, { gameId: duel.game.id, hexTapDone: true }, duel.game.playStartsAt + 10_000);
    expect(duel.game.hexTap!.draw).toBe(true);
    expect(duel.game.hexTap!.winnerId).toBeNull();
    for (const id of [a!, b!]) {
      const phone = duel.room.syncFor(id, false).private?.prompt.miniGame?.hexTap;
      expect(phone?.draw).toBe(true);
      expect(phone?.winnerId).toBeNull();
      expect(phone?.resultMessage).toMatch(/Draw/i);
      expect(phone?.resultMessage).not.toMatch(/You won/i);
    }
    duel.room.tick((duel.game.hexTap!.revealUntil ?? duel.game.playStartsAt) + 1);
    const washup = duel.room.toPublicState().roundWashup!;
    expect(washup.contests[0]?.players.every((row) => row.outcome === 'tie')).toBe(true);
    expect(washup.changes).toEqual([]);
    expect(duel.room.players.every((player) => player.lives === lives[player.id])).toBe(true);
    const duelCard = duel.room.toPublicState().lastSummary.find((event) => event.duel)?.duel;
    expect(duelCard?.draw).toBe(true);
    expect(duelCard?.sides.every((side) => side.outcome === 'draw')).toBe(true);
    expect(duel.room.toPublicState().lastSummary.map((event) => event.text).join(' ')).toMatch(/drew/i);
    expect(duel.room.toPublicState().lastSummary.map((event) => event.text).join(' ')).not.toMatch(/won the duel/i);
  });

  it('explains the Wait-then-TAP sprint and solo tap target upfront', () => {
    expect(GAME_RULES.quick_draw).toBe('Wait for TAP!, then tap as fast as you can for 10 seconds. Tapping early adds a 1s penalty!');
    expect(mysteryWinCondition('quick_draw', 'Wood')).toMatch(/35 taps/);
    expect(mysteryWinCondition('quick_draw', 'Wood')).toMatch(/1s penalty/);
    expect(quickDrawWinner({ a: 24, b: 18 }, ['a', 'b'])).toBe('a');
    expect(quickDrawWinner({ a: 12, b: 12 }, ['a', 'b'])).toBeNull();
    expect(quickDrawSoloPassed(QUICK_DRAW_SOLO_TARGET)).toBe(true);
    expect(quickDrawSoloPassed(QUICK_DRAW_SOLO_TARGET - 1)).toBe(false);
    expect(quickDrawUnlockAt(1000, 2)).toBe(1000 + 2 * QUICK_DRAW_PENALTY_MS);
  });

  it('holds a Wait phase, then counts a 10-second TAP sprint', () => {
    const duel = forceKind('quick_draw', '1v1');
    const game = duel.game;
    const state = game.quickDraw!;
    const [a, b] = game.playerIds;
    expect(state.goAt - game.playStartsAt).toBeGreaterThanOrEqual(2000);
    expect(state.goAt - game.playStartsAt).toBeLessThanOrEqual(4000);
    expect(state.endsAt - state.goAt).toBe(QUICK_DRAW_SPRINT_MS);
    expect(game.durationMs).toBeGreaterThanOrEqual(QUICK_DRAW_DURATION_MS);
    expect(game.playStartsAt + game.durationMs).toBeGreaterThanOrEqual(state.endsAt);

    duel.room.submitMinigame(a!, { gameId: game.id, quickDrawTap: true }, state.goAt + 20);
    duel.room.submitMinigame(a!, { gameId: game.id, quickDrawTap: true }, state.goAt + 40);
    duel.room.submitMinigame(b!, { gameId: game.id, quickDrawTap: true }, state.goAt + 30);
    expect(state.taps[a!]).toBe(2);
    expect(state.taps[b!]).toBe(1);
    expect(state.finished).toBe(false);

    duel.room.tick(state.endsAt);
    expect(state.finished).toBe(true);
    expect(state.winnerId).toBe(a);
    expect(game.results[a!]).toBe(2);
    expect(game.results[b!]).toBe(1);
  });

  it('applies a stacking +1s false-start penalty that delays valid taps', () => {
    const duel = forceKind('quick_draw', '1v1');
    const game = duel.game;
    const state = game.quickDraw!;
    const [early, clean] = game.playerIds;

    duel.room.submitMinigame(early!, { gameId: game.id, quickDrawTap: true, falseStart: true }, state.goAt - 80);
    duel.room.submitMinigame(early!, { gameId: game.id, quickDrawTap: true }, state.goAt - 20);
    expect(state.penalties[early!]).toBe(2);
    expect(state.taps[early!]).toBe(0);

    duel.room.submitMinigame(early!, { gameId: game.id, quickDrawTap: true }, state.goAt + 500);
    expect(state.taps[early!]).toBe(0);
    duel.room.submitMinigame(early!, { gameId: game.id, quickDrawTap: true }, state.goAt + QUICK_DRAW_PENALTY_MS * 2);
    expect(state.taps[early!]).toBe(1);

    duel.room.submitMinigame(clean!, { gameId: game.id, quickDrawTap: true }, state.goAt + 10);
    duel.room.submitMinigame(clean!, { gameId: game.id, quickDrawTap: true }, state.goAt + 20);
    expect(state.taps[clean!]).toBe(2);

    duel.room.tick(state.endsAt);
    expect(state.winnerId).toBe(clean);
  });

  it('rejects a Quick Draw tap after the 10-second sprint even before the room tick', () => {
    const { room, game } = forceKind('quick_draw', 'ffa');
    const [id] = game.playerIds;
    const late = game.quickDraw!.endsAt;
    expect(() => room.submitMinigame(id!, { gameId: game.id, quickDrawTap: true }, late)).toThrow('Time is up');
    expect(game.quickDraw!.taps[id!]).toBe(0);
    expect(game.quickDraw!.finished).toBe(true);
  });

  it('lets a solo Mystery Game win at the tap target and lose below it', () => {
    const win = forceKind('quick_draw', 'solo');
    const winner = win.game.playerIds[0]!;
    const winState = win.game.quickDraw!;
    for (let i = 0; i < QUICK_DRAW_SOLO_TARGET; i++) {
      win.room.submitMinigame(winner, { gameId: win.game.id, quickDrawTap: true }, winState.goAt + 10 + i);
    }
    win.room.tick(winState.endsAt);
    win.room.tick((win.game.quickDraw!.revealUntil ?? winState.endsAt) + 1);
    expect(win.game.results[winner]).toBe(QUICK_DRAW_SOLO_TARGET);
    expect(win.room.players.find((player) => player.id === winner)?.mysteryOutcome).toBe('win');

    const lose = forceKind('quick_draw', 'solo');
    const loser = lose.game.playerIds[0]!;
    const loseState = lose.game.quickDraw!;
    for (let i = 0; i < QUICK_DRAW_SOLO_TARGET - 1; i++) {
      lose.room.submitMinigame(loser, { gameId: lose.game.id, quickDrawTap: true }, loseState.goAt + 10 + i);
    }
    lose.room.tick(loseState.endsAt);
    lose.room.tick((lose.game.quickDraw!.revealUntil ?? loseState.endsAt) + 1);
    expect(lose.game.results[loser]).toBe(QUICK_DRAW_SOLO_TARGET - 1);
    expect(lose.room.players.find((player) => player.id === loser)?.mysteryOutcome).toBe('lose');
  });

  it('resolves Brawl Quick Draw by tap count and treats a tie as a draw', () => {
    const ffa = forceKind('quick_draw', 'ffa');
    const [high, mid, low] = ffa.game.playerIds;
    const goAt = ffa.game.quickDraw!.goAt;
    for (let i = 0; i < 8; i++) ffa.room.submitMinigame(high!, { gameId: ffa.game.id, quickDrawTap: true }, goAt + 10 + i);
    for (let i = 0; i < 5; i++) ffa.room.submitMinigame(mid!, { gameId: ffa.game.id, quickDrawTap: true }, goAt + 10 + i);
    for (let i = 0; i < 2; i++) ffa.room.submitMinigame(low!, { gameId: ffa.game.id, quickDrawTap: true }, goAt + 10 + i);
    ffa.room.tick(ffa.game.quickDraw!.endsAt);
    expect(ffa.game.quickDraw!.winnerId).toBe(high);
    expect(ffa.game.results[low!]).toBe(2);

    const duel = forceKind('quick_draw', '1v1');
    const [a, b] = duel.game.playerIds;
    duel.room.submitMinigame(a!, { gameId: duel.game.id, quickDrawTap: true }, duel.game.quickDraw!.goAt + 15);
    duel.room.submitMinigame(b!, { gameId: duel.game.id, quickDrawTap: true }, duel.game.quickDraw!.goAt + 16);
    duel.room.tick(duel.game.quickDraw!.endsAt);
    expect(duel.game.quickDraw!.draw).toBe(true);
    expect(duel.game.quickDraw!.winnerId).toBeNull();
  });

  it('finishes a bot-only Quick Draw without a presentation wait', () => {
    const { room, game } = forceKind('quick_draw', 'ffa');
    for (const player of room.players) player.isBot = true;
    room.tick(game.quickDraw!.endsAt + 1);
    expect(game.quickDraw!.finished).toBe(true);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');
  });

  it('does not award Quick Draw taps to a missing player', () => {
    const duel = forceKind('quick_draw', '1v1');
    const [early, missing] = duel.game.playerIds;
    const state = duel.game.quickDraw!;
    duel.room.submitMinigame(early!, { gameId: duel.game.id, quickDrawTap: true }, state.goAt - 1);
    duel.room.tick(state.endsAt);
    expect(state.taps[missing!]).toBe(0);
    expect(state.penalties[early!]).toBe(1);

    const ffa = forceKind('quick_draw', 'ffa');
    const [real, absent] = ffa.game.playerIds;
    const goAt = ffa.game.quickDraw!.goAt;
    ffa.room.submitMinigame(real!, { gameId: ffa.game.id, quickDrawTap: true }, goAt + 40);
    ffa.room.expirePhase(ffa.game.quickDraw!.endsAt + 1);
    expect(ffa.game.quickDraw!.winnerId).toBe(real);
    expect(ffa.room.toPublicState().roundWashup?.contests[0]?.players.find((row) => row.id === absent)).toMatchObject({
      noShow: true,
      score: null,
    });
  });
});
