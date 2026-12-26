import { describe, expect, it } from 'vitest';
import { ESTIMATE_BANK, estimateToleranceRatio } from '../server/src/game/estimateBank.ts';
import { HIGHER_LOWER_BANK } from '../server/src/game/higherLowerBank.ts';
import { generateMathSprint } from '../server/src/game/mathSprint.ts';
import { generateMemorySequence, memoryPrefixScore, memorySequenceLength } from '../server/src/game/memoryFlash.ts';
import {
  ALL_MINI_GAME_KINDS,
  DUEL_MINI_GAME_KINDS,
  FFA_MINI_GAME_KINDS,
  pickRotatingKind,
  quizShare,
  rememberMiniGameKind,
  SOLO_MINI_GAME_KINDS,
} from '../server/src/game/miniGameRotation.ts';
import { hexBoardLabel } from '../server/src/game/mapGen.ts';
import { createRng } from '../server/src/game/rng.ts';
import { TRIVIA_BANK } from '../server/src/game/triviaBank.ts';
import { finishSummary, makeRoom, playPeacefulRound, readyAll, resolveEncountersPeacefully, skipSolos, stayAll } from './helpers.ts';

describe('expanded banks and new mini-games', () => {
  it('bundles 80+ trivia questions across all four age brackets', () => {
    expect(TRIVIA_BANK.length).toBeGreaterThanOrEqual(80);
    expect(TRIVIA_BANK.some((q) => q.tags.includes('under18'))).toBe(true);
    expect(TRIVIA_BANK.some((q) => q.tags.includes('19-35'))).toBe(true);
    expect(TRIVIA_BANK.some((q) => q.tags.includes('36-60'))).toBe(true);
    expect(TRIVIA_BANK.some((q) => q.tags.includes('61+'))).toBe(true);
  });

  it('bundles 50+ estimate questions and 40+ higher-or-lower pairs', () => {
    expect(ESTIMATE_BANK.length).toBeGreaterThanOrEqual(50);
    expect(ESTIMATE_BANK.every((q) => estimateToleranceRatio(q) >= 0.12 - 1e-9)).toBe(true);
    const pitch = ESTIMATE_BANK.find((q) => q.id === 'e32')!;
    expect(pitch.tolerance).toBeGreaterThanOrEqual(15);
    const jet = ESTIMATE_BANK.find((q) => q.id === 'e01')!;
    expect(jet.tolerance).toBeGreaterThanOrEqual(100);
    expect(HIGHER_LOWER_BANK.length).toBeGreaterThanOrEqual(40);
    expect(HIGHER_LOWER_BANK.every((q) => q.left && q.right && (q.answer === 'left' || q.answer === 'right'))).toBe(true);
  });

  it('generates clean math sprints and memory sequences', () => {
    const rng = createRng(21);
    const math = generateMathSprint(rng, 3);
    expect(math).toHaveLength(3);
    expect(math.every((q) => q.options.length === 4 && q.answer >= 0 && q.answer < 4)).toBe(true);
    expect(memorySequenceLength({ edgeActive: false, round: 1, suddenDeath: false })).toBe(4);
    expect(memorySequenceLength({ edgeActive: false, round: 5, suddenDeath: false })).toBe(5);
    expect(memorySequenceLength({ edgeActive: true, round: 5, suddenDeath: false })).toBe(3);
    const sequence = generateMemorySequence(rng, 4);
    expect(sequence).toHaveLength(4);
    expect(memoryPrefixScore(sequence, sequence)).toBe(4);
    expect(memoryPrefixScore([sequence[0]!, (sequence[1]! + 1) % 9], sequence)).toBe(1);
  });

  it('rotates mini-game kinds without back-to-back repeats', () => {
    expect(ALL_MINI_GAME_KINDS).toHaveLength(14);
    expect(ALL_MINI_GAME_KINDS).toEqual(expect.arrayContaining(['hex_tap', 'quick_draw']));
    expect(FFA_MINI_GAME_KINDS).toEqual(expect.arrayContaining(['hex_tap', 'quick_draw']));
    expect(SOLO_MINI_GAME_KINDS).toContain('hex_tap');
    expect(SOLO_MINI_GAME_KINDS).not.toContain('quick_draw');
    expect(DUEL_MINI_GAME_KINDS).toContain('tic_tac_toe');
    expect(DUEL_MINI_GAME_KINDS).toEqual(expect.arrayContaining(['split_or_steal', 'connect_four', 'rps']));
    expect(FFA_MINI_GAME_KINDS).not.toContain('tic_tac_toe');
    expect(FFA_MINI_GAME_KINDS).not.toContain('split_or_steal');
    expect(FFA_MINI_GAME_KINDS).not.toContain('connect_four');
    expect(FFA_MINI_GAME_KINDS).not.toContain('rps');
    expect(SOLO_MINI_GAME_KINDS).not.toContain('tic_tac_toe');
    const rng = createRng(99);
    let recent: typeof DUEL_MINI_GAME_KINDS = [];
    const picks: string[] = [];
    for (let i = 0; i < 16; i++) {
      const kind = pickRotatingKind(rng, DUEL_MINI_GAME_KINDS, recent);
      if (picks.length > 0) expect(kind).not.toBe(picks[picks.length - 1]);
      picks.push(kind);
      recent = rememberMiniGameKind(recent, kind, DUEL_MINI_GAME_KINDS.length);
    }
    expect(new Set(picks).size).toBeGreaterThan(4);
    expect(FFA_MINI_GAME_KINDS).not.toContain('reaction');
    expect(SOLO_MINI_GAME_KINDS).toEqual(expect.arrayContaining(['memory', 'math', 'higher_lower', 'blind', 'trivia', 'estimate', 'precision']));
  });

  it('weights quiz games to about 25-30% of solo, FFA, duel, and Showdown picks', () => {
    for (const pool of [SOLO_MINI_GAME_KINDS, FFA_MINI_GAME_KINDS, DUEL_MINI_GAME_KINDS]) {
      const rng = createRng(2026);
      let recent: typeof pool = [];
      const picks: typeof pool = [];
      for (let i = 0; i < 240; i++) {
        const kind = pickRotatingKind(rng, pool, recent);
        if (picks.length > 0) expect(kind).not.toBe(picks[picks.length - 1]);
        picks.push(kind);
        recent = rememberMiniGameKind(recent, kind, pool.length);
      }
      const share = quizShare(picks);
      expect(share).toBeGreaterThanOrEqual(0.24);
      expect(share).toBeLessThanOrEqual(0.31);
    }
  });

  it('sends instant trivia feedback after each answer without leaking the key first', () => {
    const { room, solo, game } = (() => {
      for (let seed = 500; seed < 620; seed++) {
        const room = makeRoom(3, seed);
        readyAll(room);
        const solo = room.players[0]!;
        room.placePlayer(solo.id, 0, 0);
        room.placePlayer(room.players[1]!.id, 1, 0);
        room.placePlayer(room.players[2]!.id, -1, 0);
        stayAll(room);
        room.recentSoloKinds[solo.id] = SOLO_MINI_GAME_KINDS.filter((item) => item !== 'trivia');
        room.submitMystery(solo.id, 'open');
        skipSolos(room);
        resolveEncountersPeacefully(room);
        const game = room.miniGames.find((g) => g.mode === 'solo' && g.playerIds.includes(solo.id));
        if (game?.kind === 'trivia') return { room, solo, game };
      }
      throw new Error('Could not roll solo trivia');
    })();
    const before = room.syncFor(solo.id, false).private?.prompt.miniGame;
    expect(before?.answerFeedback).toBeUndefined();
    expect(JSON.stringify(before)).not.toContain('"answer":');
    const first = game.triviaViews[solo.id]![0]!;
    room.submitMinigame(solo.id, { gameId: game.id, triviaIndex: first.answer, elapsedMs: 250 }, game.startedAt + 250);
    const after = room.syncFor(solo.id, false).private?.prompt.miniGame;
    expect(after?.answerFeedback?.correct).toBe(true);
    expect(after?.answerFeedback?.message).toBe('Correct!');
    expect(after?.trivia?.questionNumber).toBe(2);
  });

  it('scores memory, math, and higher-or-lower by correct count then time', () => {
    const room = makeRoom(2, 404);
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
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase(9_000);
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const game = room.miniGames[0]!;
    const a = room.players[0]!;
    const b = room.players[1]!;

    if (game.kind === 'memory') {
      for (const tap of game.memorySequences[a.id] ?? game.memorySequence) {
        room.submitMinigame(a.id, { gameId: game.id, memoryTap: tap, elapsedMs: 900 });
      }
      const seq = game.memorySequences[b.id] ?? game.memorySequence;
      room.submitMinigame(b.id, { gameId: game.id, memoryTap: (seq[0]! + 1) % 9, elapsedMs: 200 });
      expect(game.results[a.id]!).toBeGreaterThan(game.results[b.id]!);
    } else if (game.kind === 'math') {
      for (let i = 0; i < game.mathQuestions.length; i++) {
        room.submitMinigame(a.id, { gameId: game.id, mathIndex: game.mathViews[a.id]![i]!.answer, elapsedMs: 400 });
        const view = game.mathViews[b.id]![i]!;
        room.submitMinigame(b.id, { gameId: game.id, mathIndex: (view.answer + 1) % view.options.length, elapsedMs: 200 });
      }
      expect(game.mathCorrect[a.id]).toBe(3);
      expect(game.results[a.id]!).toBeGreaterThan(game.results[b.id]!);
    } else if (game.kind === 'higher_lower') {
      for (const question of game.higherLowerQuestions) {
        room.submitMinigame(a.id, { gameId: game.id, higherLowerPick: question.answer, elapsedMs: 400 });
        room.submitMinigame(b.id, {
          gameId: game.id,
          higherLowerPick: question.answer === 'left' ? 'right' : 'left',
          elapsedMs: 200,
        });
      }
      expect(game.higherLowerCorrect[a.id]).toBe(4);
      expect(game.results[a.id]!).toBeGreaterThan(game.results[b.id]!);
    } else {
      expect(['precision', 'trivia', 'blind', 'reaction', 'estimate', 'hex_tap', 'quick_draw', 'memory', 'math', 'higher_lower', 'tic_tac_toe', 'split_or_steal', 'connect_four', 'rps']).toContain(game.kind);
    }
  });
});

describe('murder feed alerts', () => {
  it('logs a red murder event with the victim name and hex label', () => {
    const room = makeRoom(3, 7);
    readyAll(room);
    const murderer = room.players.find((p) => p.role === 'MURDERER')!;
    const victim = room.players.find((p) => p.id !== murderer.id)!;
    const other = room.players.find((p) => p.id !== murderer.id && p.id !== victim.id)!;
    room.placePlayer(murderer.id, 0, 0);
    room.placePlayer(victim.id, 0, 0);
    room.placePlayer(other.id, 1, 0);

    stayAll(room);
    skipSolos(room);
    room.submitPoison(murderer.id, victim.id);
    resolveEncountersPeacefully(room);
    room.expirePhase(20_000);
    expect(room.phase).toBe('ROUND_SUMMARY_AND_COLLAPSE');

    finishSummary(room);
    playPeacefulRound(room);

    const murder = room.lastSummary.find((e) => e.kind === 'murder');
    expect(murder).toBeTruthy();
    expect(murder!.severity).toBe('danger');
    expect(murder!.text).toContain(victim.name);
    expect(murder!.text).toContain('was murdered on');
    expect(murder!.text).toContain(`(${hexBoardLabel(0, 0)})`);
    expect(murder!.text.toLowerCase()).toMatch(/centre|safe|wood|food|iron/);
    expect(room.toPublicState().map.find((h) => h.q === 0 && h.r === 0)?.label).toBe(hexBoardLabel(0, 0));
  });
});
