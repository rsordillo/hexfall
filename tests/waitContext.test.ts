import { describe, expect, it } from 'vitest';
import { GAME_TITLES } from '../shared/gameRules.ts';
import { buildWaitContext, fightStatusLabel } from '../shared/waitContext.ts';
import type { PublicMiniGame, PublicPlayer, PublicRoomState } from '../shared/types.ts';
import { makeRoom, readyAll, skipSolos, stayAll } from './helpers.ts';

const emoji = (value: string) => ({ type: 'emoji' as const, value });

function player(id: string, name: string, extras: Partial<PublicPlayer> = {}): PublicPlayer {
  return {
    id,
    name,
    avatar: emoji('🦊'),
    lives: 3,
    shields: 0,
    isAlive: true,
    connected: true,
    q: 0,
    r: 0,
    ...extras,
  };
}

function publicState(overrides: Partial<PublicRoomState> = {}): PublicRoomState {
  return {
    roomCode: 'TEST',
    phase: 'MINIGAMES_AND_BOXES',
    round: 1,
    phaseEndsAt: 10_000,
    phaseStartedAt: 1_000,
    serverNow: 2_000,
    players: [player('a', 'Alex'), player('b', 'Blair'), player('c', 'Casey')],
    map: [],
    joinUrl: '',
    joinUrlOverride: null,
    lanCandidates: [],
    damageFeed: [],
    lastSummary: [],
    roundWashup: null,
    encounters: [],
    miniGames: [],
    winnerId: null,
    murdererReveal: null,
    murdererReveals: [],
    hasMurderer: false,
    roundUpBanner: null,
    outerWarning: false,
    activeRing: 2,
    collapseCountdown: null,
    suddenDeath: false,
    showdown: false,
    maxLives: 3,
    clues: [],
    readyCount: 0,
    readyNeeded: 3,
    playerCount: 3,
    humanCount: 3,
    botCount: 0,
    minPlayers: 2,
    maxPlayers: 20,
    lobbyWaitingForPlayers: false,
    includeTrivia: false,
    includeMassBrawl: true,
    includeMurderer: true,
    disabledMiniGames: [],
    matchId: 'm1',
    paused: false,
    pausedRemainingMs: null,
    allReadyCountdown: false,
    ...overrides,
  };
}

function duelGame(overrides: Partial<PublicMiniGame> = {}): PublicMiniGame {
  return {
    id: 'g1',
    kind: 'hex_tap',
    mode: '1v1',
    playerIds: ['a', 'b'],
    hex: { q: 0, r: 0 },
    status: 'running',
    playStarted: true,
    playStartsAt: 1_500,
    readyEndsAt: 1_200,
    readyCount: 2,
    lineupUntil: 1_200,
    ...overrides,
  };
}

function startDuelWithSpectator(seed = 101) {
  const room = makeRoom(3, seed);
  readyAll(room);
  room.placePlayer(room.players[0]!.id, 0, 0);
  room.placePlayer(room.players[1]!.id, 0, 0);
  room.placePlayer(room.players[2]!.id, 1, 0);
  stayAll(room);
  skipSolos(room);
  const spectator = room.players[2]!;
  if (room.phase === 'ENCOUNTER_DECISION') {
    const prompt = room.syncFor(spectator.id, false).private?.prompt;
    if (prompt?.type === 'duel_request') room.skipDuelRequest(spectator.id);
    const murderer = room.players.find((item) => item.role === 'MURDERER' && item.isAlive);
    if (murderer && room.phase === 'ENCOUNTER_DECISION') {
      try { room.skipPoison(murderer.id); } catch { /* optional */ }
    }
    if (room.phase === 'ENCOUNTER_DECISION') room.expirePhase();
  }
  return { room, spectator };
}

describe('wait context', () => {
  it('never uses a bare Waiting line under Wait', () => {
    const context = buildWaitContext({
      pub: publicState({ phase: 'ENCOUNTER_DECISION', miniGames: [] }),
      youId: 'c',
      promptType: 'wait',
      promptMessage: 'Waiting',
    });
    expect(context.status.toLowerCase()).not.toBe('waiting');
    expect(context.status).not.toMatch(/^waiting$/i);
  });

  it('describes a live duel for a player who is not fighting', () => {
    const context = buildWaitContext({
      pub: publicState({ miniGames: [duelGame()] }),
      youId: 'c',
      promptType: 'wait',
      promptMessage: 'Watch the board',
    });
    expect(context.fights).toHaveLength(1);
    expect(context.fights[0]?.versus).toBe('Alex vs Blair');
    expect(context.fights[0]?.title).toBe(GAME_TITLES.hex_tap);
    expect(context.fights[0]?.status).toBe('Playing');
    expect(context.status).toContain('Alex');
    expect(context.status).toContain('Blair');
    expect(context.status.toLowerCase()).toContain('finish');
  });

  it('labels tap-to-start, play, and result reveal from public minigame clocks', () => {
    expect(fightStatusLabel(duelGame({ playStarted: false, status: 'waiting', lineupUntil: 4_000, readyEndsAt: 8_000 }), 2_000)).toBe('Lining up');
    expect(fightStatusLabel(duelGame({ playStarted: false, status: 'waiting', lineupUntil: 1_000, readyEndsAt: 5_000 }), 2_000)).toBe('Tapping ready');
    expect(fightStatusLabel(duelGame({ playStarted: false, status: 'waiting', lineupUntil: 1_000, readyEndsAt: 1_000 }), 2_000)).toBe('Starting');
    expect(fightStatusLabel(duelGame({ status: 'done' }), 2_000)).toBe('Revealing results');
  });

  it('shows who is still choosing a move without revealing destinations', () => {
    const room = makeRoom(3, 102);
    readyAll(room);
    const mover = room.players[0]!;
    room.submitMove(mover.id, { q: mover.q, r: mover.r });
    const pub = room.toPublicState();
    expect(pub.players.find((item) => item.id === mover.id)?.moveLocked).toBe(true);
    expect(JSON.stringify(pub)).not.toContain('pendingMove');
    const context = buildWaitContext({
      pub,
      youId: mover.id,
      promptType: 'move',
      submittedMove: true,
    });
    expect(context.waitingPlayers.map((item) => item.name).sort()).toEqual(['Blair', 'Casey']);
    expect(context.status).toContain('Blair');
    expect(context.status).toContain('Casey');
    expect(context.status).toContain('lock a move');
  });

  it('says moves are resolving once everyone has locked in', () => {
    const room = makeRoom(3, 103);
    readyAll(room);
    for (const item of room.players) room.submitMove(item.id, { q: item.q, r: item.r });
    const pub = room.toPublicState();
    const context = buildWaitContext({
      pub: { ...pub, phase: 'MOVEMENT' },
      youId: room.players[0]!.id,
      promptType: 'move',
      submittedMove: true,
    });
    if (room.phase === 'MOVEMENT') {
      expect(context.status).toContain('Moves resolving');
    } else {
      expect(room.phase).toBe('REVEAL_AND_BOX');
    }
  });

  it('lets a spectator follow an active duel from public state', () => {
    const { room, spectator } = startDuelWithSpectator();
    expect(room.phase).toBe('MINIGAMES_AND_BOXES');
    const sync = room.syncFor(spectator.id, false);
    expect(sync.private?.prompt.type).toBe('wait');
    const pub = sync.public;
    expect(pub.miniGames[0]?.playerIds).toHaveLength(2);
    expect(pub.miniGames[0]?.playStarted).toBe(true);
    expect(JSON.stringify(pub)).not.toContain('MURDERER');
    expect(pub.murdererReveal).toBeNull();
    const context = buildWaitContext({
      pub,
      youId: spectator.id,
      promptType: 'wait',
      promptMessage: sync.private?.prompt.message,
    });
    expect(context.fights[0]?.players.map((item) => item.name).sort()).toEqual(['Alex', 'Blair']);
    expect(context.fights[0]?.title).toBe(GAME_TITLES[pub.miniGames[0]!.kind]);
    expect(['Lining up', 'Tapping ready', 'Starting', 'Playing', 'Revealing results']).toContain(context.fights[0]?.status);
    expect(context.status.toLowerCase()).not.toBe('waiting');
  });

  it('shows a brawl lineup while encounter decisions are still open', () => {
    const room = makeRoom(3, 104);
    readyAll(room);
    for (const item of room.players) room.placePlayer(item.id, 0, 0);
    stayAll(room);
    skipSolos(room);
    expect(room.phase).toBe('ENCOUNTER_DECISION');
    const pub = room.toPublicState();
    const context = buildWaitContext({
      pub,
      youId: room.players[0]!.id,
      promptType: 'wait',
      promptMessage: 'Waiting',
    });
    expect(context.fights[0]?.kind).toBe('brawl');
    expect(context.fights[0]?.players).toHaveLength(3);
    expect(context.status).toContain('Brawl starting');
  });

  it('describes collapse and showdown without leaking the Murderer', () => {
    const collapse = buildWaitContext({
      pub: publicState({
        phase: 'ROUND_SUMMARY_AND_COLLAPSE',
        collapseCountdown: 1,
        map: [{ q: 1, r: 0, ring: 2, revealed: true, collapsed: false, warning: true, cracking: true, tile: 'wood', label: 'B2' }],
      }),
      youId: 'c',
      promptType: 'spectate',
      alive: false,
    });
    expect(collapse.status).toContain('Collapsing outer hexes');

    const showdown = buildWaitContext({
      pub: publicState({
        showdown: true,
        players: [player('a', 'Alex'), player('b', 'Blair'), player('c', 'Casey', { isAlive: false })],
        miniGames: [duelGame()],
      }),
      youId: 'c',
      promptType: 'spectate',
      alive: false,
    });
    expect(showdown.status).toContain('Showdown');
    expect(showdown.status).toContain(GAME_TITLES.hex_tap);
    expect(showdown.fights[0]?.versus).toBe('Alex vs Blair');
    expect(JSON.stringify(showdown)).not.toContain('Murderer');
  });
});
