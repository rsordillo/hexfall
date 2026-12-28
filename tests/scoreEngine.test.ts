import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MUSIC_TRACKS, trackForCue } from '../web/src/lib/audioCatalog.ts';
import {
  contestLineupPending,
  scoreInputFromPublic,
  selectScoreState,
  type ScoreCueInput,
} from '../web/src/lib/scoreCue.ts';
import {
  recordedMusic,
  SCORE_BUS_CEILING,
  SCORE_GAIN_CEILING,
  scoreEngine,
  stopScore,
} from '../web/src/lib/scoreEngine.ts';
import { soundEngine } from '../web/src/lib/soundEngine.ts';
import type { PublicRoomState } from '../shared/types.ts';
import { createdAudio, installBrowserAudio, uninstallBrowserAudio } from './audioTestHarness.ts';

function cueInput(partial: Partial<ScoreCueInput> = {}): ScoreCueInput {
  return {
    phase: 'MOVEMENT',
    showdown: false,
    suddenDeath: false,
    outerWarning: false,
    collapsedRatio: 0,
    lowestLifeRatio: 1,
    lineupPending: false,
    cinematicActive: false,
    roundUp: false,
    muted: false,
    ...partial,
  };
}

function fakePublic(partial: Partial<PublicRoomState> = {}): PublicRoomState {
  return {
    roomCode: 'ABCD',
    phase: 'MOVEMENT',
    round: 2,
    phaseEndsAt: null,
    phaseStartedAt: null,
    serverNow: 0,
    players: [
      { id: 'a', name: 'Alex', lives: 4, isAlive: true } as PublicRoomState['players'][number],
      { id: 'b', name: 'Blair', lives: 3, isAlive: true } as PublicRoomState['players'][number],
    ],
    map: Array.from({ length: 19 }, (_, index) => ({ collapsed: index < 2 })) as PublicRoomState['map'],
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
    activeRing: 1,
    collapseCountdown: null,
    suddenDeath: false,
    showdown: false,
    maxLives: 5,
    clues: [],
    readyCount: 0,
    readyNeeded: 0,
    playerCount: 2,
    humanCount: 2,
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
    ...partial,
  };
}

describe('score cue selection', () => {
  it('silences lobby-adjacent states that already have their own scores', () => {
    expect(selectScoreState(cueInput({ muted: true })).cue).toBe('silence');
    expect(selectScoreState(cueInput({ cinematicActive: true })).cue).toBe('silence');
    expect(selectScoreState(cueInput({ phase: 'GAME_OVER' })).cue).toBe('silence');
    expect(selectScoreState(cueInput({ phase: null })).cue).toBe('silence');
  });

  it('selects theatrical cues for exploration, combat, collapse, and Showdown', () => {
    expect(selectScoreState(cueInput({ phase: 'LOBBY' })).cue).toBe('lobby');
    expect(selectScoreState(cueInput({ phase: 'MOVEMENT' })).cue).toBe('explore');
    expect(selectScoreState(cueInput({ phase: 'MOVEMENT', outerWarning: true })).cue).toBe('board-tension');
    expect(selectScoreState(cueInput({ phase: 'MOVEMENT', collapsedRatio: 0.4 })).cue).toBe('board-tension');
    expect(selectScoreState(cueInput({ phase: 'MOVEMENT', lowestLifeRatio: 0.2 })).cue).toBe('board-tension');
    expect(selectScoreState(cueInput({ phase: 'ENCOUNTER_DECISION' })).cue).toBe('lineup');
    expect(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', lineupPending: true })).cue).toBe('lineup');
    expect(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES' })).cue).toBe('combat');
    expect(selectScoreState(cueInput({ phase: 'ROUND_SUMMARY_AND_COLLAPSE' })).cue).toBe('collapse');
    expect(selectScoreState(cueInput({ phase: 'MOVEMENT', roundUp: true })).cue).toBe('collapse');
    expect(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })).cue).toBe('showdown');
    expect(selectScoreState(cueInput({ phase: 'MOVEMENT', showdown: true, outerWarning: true })).cue).toBe('showdown');
  });

  it('raises board tension as rings collapse or lives run low', () => {
    const calm = selectScoreState(cueInput({ phase: 'MOVEMENT' }));
    const tense = selectScoreState(cueInput({ phase: 'MOVEMENT', collapsedRatio: 0.5, lowestLifeRatio: 0.2, outerWarning: true }));
    expect(tense.cue).toBe('board-tension');
    expect(tense.intensity).toBeGreaterThan(calm.intensity);
    expect(tense.tension).toBeGreaterThan(calm.tension);
  });

  it('reads lineup, collapse, and Showdown flags from public room state', () => {
    expect(contestLineupPending('MINIGAMES_AND_BOXES', [{ mode: '1v1', playStarted: false }])).toBe(true);
    const showdown = scoreInputFromPublic(fakePublic({
      phase: 'MINIGAMES_AND_BOXES',
      showdown: true,
      miniGames: [{ mode: '1v1', playStarted: true } as PublicRoomState['miniGames'][number]],
    }));
    expect(selectScoreState(showdown).cue).toBe('showdown');
    const collapse = scoreInputFromPublic(fakePublic({ phase: 'ROUND_SUMMARY_AND_COLLAPSE', roundUpBanner: 'Mass Brawl!' }));
    expect(selectScoreState(collapse).cue).toBe('collapse');
  });

  it('maps moods onto the chosen orchestral tracks', () => {
    expect(trackForCue('lobby')).toBe('explore');
    expect(trackForCue('explore')).toBe('explore');
    expect(trackForCue('board-tension')).toBe('explore');
    expect(trackForCue('lineup')).toBe('battle');
    expect(trackForCue('combat')).toBe('battle');
    expect(trackForCue('collapse')).toBe('battle');
    expect(trackForCue('showdown')).toBe('finale');
    expect(trackForCue('silence')).toBeNull();
    expect(MUSIC_TRACKS.explore).toContain('chest-of-adventure.mp3');
    expect(MUSIC_TRACKS.battle).toContain('wasteland-showdown.mp3');
    expect(MUSIC_TRACKS.finale).toContain('heroic-demise.mp3');
    expect(MUSIC_TRACKS.victory).toContain('victory-fanfare.mp3');
  });
});

describe('orchestral score engine', () => {
  beforeEach(() => {
    uninstallBrowserAudio();
  });

  afterEach(() => {
    uninstallBrowserAudio();
  });

  it('no-ops safely when HTML audio is unavailable', () => {
    Reflect.deleteProperty(globalThis, 'window');
    Reflect.deleteProperty(globalThis, 'Audio');
    expect(() => {
      scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
      scoreEngine.sync(selectScoreState(cueInput({ showdown: true, phase: 'MINIGAMES_AND_BOXES' })));
      stopScore();
      scoreEngine.resetForTests();
    }).not.toThrow();
    expect(scoreEngine.snapshot().playing).toBe(false);
  });

  it('respects mute and does not start tracks', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.unlock();
    soundEngine.setMuted(true);
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })));
    expect(recordedMusic()).toHaveLength(0);
    expect(scoreEngine.snapshot().playing).toBe(false);
  });

  it('starts the Showdown track under the music ceiling', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })));
    const snap = scoreEngine.snapshot();
    expect(snap.cue).toBe('showdown');
    expect(snap.track).toBe('finale');
    expect(snap.playing).toBe(true);
    expect(recordedMusic()).toContain('finale');
    expect(SCORE_GAIN_CEILING).toBeLessThanOrEqual(0.58);
    expect(SCORE_BUS_CEILING).toBeLessThanOrEqual(0.72);
    const playing = createdAudio().filter((audio) => !audio.paused && audio.src.includes('heroic-demise'));
    expect(playing.length).toBeGreaterThan(0);
    expect(playing.every((audio) => audio.volume <= SCORE_GAIN_CEILING)).toBe(true);
    expect(playing.every((audio) => audio.loop)).toBe(true);
  });

  it('crossfades from exploration into Showdown and stops cleanly', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
    expect(scoreEngine.snapshot().cue).toBe('explore');
    expect(scoreEngine.snapshot().track).toBe('explore');
    const explore = createdAudio().filter((audio) => audio.src.includes('chest-of-adventure') && !audio.paused);
    expect(explore.length).toBeGreaterThan(0);
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })));
    expect(scoreEngine.snapshot().cue).toBe('showdown');
    expect(scoreEngine.snapshot().track).toBe('finale');
    expect(scoreEngine.snapshot().playing).toBe(true);
    expect(recordedMusic()).toEqual(['explore', 'finale']);
    stopScore();
    expect(scoreEngine.snapshot().playing).toBe(false);
    expect(scoreEngine.snapshot().cue).toBe('silence');
    expect(explore.every((audio) => audio.paused)).toBe(true);
  });

  it('keeps the exploration loop when the mood stays on the map', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'LOBBY' })));
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT', outerWarning: true })));
    expect(recordedMusic()).toEqual(['explore']);
    expect(scoreEngine.snapshot().track).toBe('explore');
    expect(scoreEngine.snapshot().playing).toBe(true);
  });

  it('applies Music slider changes during playback and crossfades', async () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.setMusicVolume(1);
    soundEngine.unlock();
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const explore = createdAudio().find((audio) => audio.src.includes('chest-of-adventure') && !audio.paused);
    expect(explore).toBeTruthy();
    expect(explore!.volume).toBeGreaterThan(0);
    soundEngine.setMusicVolume(0);
    expect(explore!.volume).toBe(0);
    soundEngine.setMusicVolume(1);
    expect(explore!.volume).toBeGreaterThan(0);

    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })));
    expect(scoreEngine.snapshot().fading).toBe(true);
    soundEngine.setMusicVolume(0);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const finale = createdAudio().find((audio) => audio.src.includes('heroic-demise') && !audio.paused);
    expect(finale).toBeTruthy();
    expect(finale!.volume).toBe(0);
    expect(scoreEngine.snapshot().fading).toBe(false);
  });

  it('clamps outgoing crossfade volumes after an interrupted Music change', async () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.setMusicVolume(1);
    soundEngine.unlock();
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
    await new Promise((resolve) => setTimeout(resolve, 1000));
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })));
    expect(scoreEngine.snapshot().fading).toBe(true);
    soundEngine.setMusicVolume(0.1);
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES' })));
    expect(scoreEngine.snapshot().fading).toBe(true);
    soundEngine.setMusicVolume(1);
    await new Promise((resolve) => setTimeout(resolve, 1000));
    const playing = createdAudio().filter((audio) => !audio.paused);
    expect(playing.length).toBeGreaterThan(0);
    expect(playing.every((audio) => audio.volume >= 0 && audio.volume <= 1)).toBe(true);
    expect(scoreEngine.snapshot().fading).toBe(false);
    expect(scoreEngine.snapshot().playing).toBe(true);
  });

  it('silences immediately when muted mid-score and stays stopped until unmuted', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES' })));
    expect(scoreEngine.snapshot().playing).toBe(true);
    expect(scoreEngine.snapshot().track).toBe('battle');
    const combat = createdAudio().filter((audio) => audio.src.includes('wasteland-showdown'));
    soundEngine.setMuted(true);
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', muted: true })));
    expect(scoreEngine.snapshot().playing).toBe(false);
    expect(combat.every((audio) => audio.paused)).toBe(true);
    const afterMute = recordedMusic().length;
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true, muted: true })));
    expect(recordedMusic().length).toBe(afterMute);
  });
});
