import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recordedVoices, resetVoiceLog } from '../web/src/lib/adventureSynth.ts';
import {
  contestLineupPending,
  scoreInputFromPublic,
  selectScoreState,
  type ScoreCueInput,
} from '../web/src/lib/scoreCue.ts';
import {
  recordedScoreGains,
  resetScoreGainLog,
  SCORE_BUS_CEILING,
  SCORE_GAIN_CEILING,
  scoreEngine,
  stopScore,
} from '../web/src/lib/scoreEngine.ts';
import { soundEngine } from '../web/src/lib/soundEngine.ts';
import type { PublicRoomState } from '../shared/types.ts';

type OscillatorTypeName = OscillatorType;

interface MockParam {
  value: number;
  setValueAtTime: (value: number, time: number) => MockParam;
  exponentialRampToValueAtTime: (value: number, time: number) => MockParam;
  linearRampToValueAtTime: (value: number, time: number) => MockParam;
  setTargetAtTime: (value: number, time: number, constant: number) => MockParam;
  cancelScheduledValues: (time: number) => MockParam;
}

interface MockNode {
  connections: MockNode[];
  connect: (dest: MockNode) => MockNode;
  disconnect: () => void;
}

interface StartedVoice {
  kind: 'oscillator' | 'noise';
  wave?: OscillatorTypeName;
  stopped: boolean;
}

const started: StartedVoice[] = [];
const oscillators: Array<MockNode & {
  type: OscillatorTypeName;
  frequency: MockParam;
  detune: MockParam;
  start: () => void;
  stop: () => void;
}> = [];

function param(value = 0): MockParam {
  const node: MockParam = {
    value,
    setValueAtTime(next) {
      node.value = next;
      return node;
    },
    exponentialRampToValueAtTime(next) {
      node.value = next;
      return node;
    },
    linearRampToValueAtTime(next) {
      node.value = next;
      return node;
    },
    setTargetAtTime(next) {
      node.value = next;
      return node;
    },
    cancelScheduledValues() {
      return node;
    },
  };
  return node;
}

function node(): MockNode {
  const current: MockNode = {
    connections: [],
    connect(dest) {
      current.connections.push(dest);
      return dest;
    },
    disconnect() {
      current.connections = [];
    },
  };
  return current;
}

class MockAudioContext {
  currentTime = 0;
  sampleRate = 44100;
  state: AudioContextState = 'running';
  destination = node();

  createGain() {
    return Object.assign(node(), { gain: param(1) });
  }

  createOscillator() {
    const voice: StartedVoice = { kind: 'oscillator', wave: 'sine', stopped: false };
    const osc = Object.assign(node(), {
      type: 'sine' as OscillatorTypeName,
      frequency: param(440),
      detune: param(0),
      start() {
        voice.wave = osc.type;
        started.push(voice);
      },
      stop() {
        voice.stopped = true;
      },
    });
    oscillators.push(osc);
    return osc;
  }

  createBufferSource() {
    const voice: StartedVoice = { kind: 'noise', stopped: false };
    return Object.assign(node(), {
      buffer: null as AudioBuffer | null,
      start() {
        started.push(voice);
      },
      stop() {
        voice.stopped = true;
      },
    });
  }

  createBiquadFilter() {
    return Object.assign(node(), {
      type: 'lowpass' as BiquadFilterType,
      frequency: param(350),
      Q: param(1),
      gain: param(0),
    });
  }

  createConvolver() {
    return Object.assign(node(), { buffer: null as AudioBuffer | null, normalize: true });
  }

  createDelay() {
    return Object.assign(node(), { delayTime: param(0) });
  }

  createDynamicsCompressor() {
    return Object.assign(node(), {
      threshold: param(-24),
      knee: param(30),
      ratio: param(12),
      attack: param(0.003),
      release: param(0.25),
    });
  }

  createStereoPanner() {
    return Object.assign(node(), { pan: param(0) });
  }

  createBuffer(channels: number, length: number, sampleRate: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return {
      numberOfChannels: channels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData(channel: number) {
        return data[channel] ?? data[0]!;
      },
    };
  }

  resume() {
    this.state = 'running';
    return Promise.resolve();
  }

  close() {
    this.state = 'closed';
    return Promise.resolve();
  }
}

function installBrowserAudio(): void {
  const store = new Map<string, string>();
  const localStorageMock = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, configurable: true });
  Object.defineProperty(globalThis, 'AudioContext', { value: MockAudioContext, configurable: true, writable: true });
}

function uninstallBrowserAudio(): void {
  scoreEngine.resetForTests();
  soundEngine.resetForTests();
  resetVoiceLog();
  resetScoreGainLog();
  started.length = 0;
  oscillators.length = 0;
  Reflect.deleteProperty(globalThis, 'AudioContext');
}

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
    matchId: 'm1',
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
});

describe('score engine scheduler', () => {
  beforeEach(() => {
    uninstallBrowserAudio();
  });

  afterEach(() => {
    uninstallBrowserAudio();
  });

  it('no-ops safely when AudioContext is unavailable', () => {
    Reflect.deleteProperty(globalThis, 'window');
    expect(() => {
      scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
      scoreEngine.sync(selectScoreState(cueInput({ showdown: true, phase: 'MINIGAMES_AND_BOXES' })));
      stopScore();
      scoreEngine.resetForTests();
    }).not.toThrow();
    expect(started).toHaveLength(0);
    expect(scoreEngine.snapshot().playing).toBe(false);
  });

  it('respects mute and does not start voices', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.unlock();
    started.length = 0;
    soundEngine.setMuted(true);
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })));
    expect(started).toHaveLength(0);
    expect(recordedVoices()).toHaveLength(0);
    expect(scoreEngine.snapshot().playing).toBe(false);
  });

  it('starts the Showdown track and keeps scheduled gains inside the ceiling', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    started.length = 0;
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })));
    const snap = scoreEngine.snapshot();
    expect(snap.cue).toBe('showdown');
    expect(snap.playing).toBe(true);
    expect(snap.voiceCount).toBeGreaterThan(8);
    expect(started.length).toBeGreaterThan(8);
    expect(SCORE_GAIN_CEILING).toBeLessThanOrEqual(0.16);
    expect(SCORE_BUS_CEILING).toBeLessThanOrEqual(0.72);
    const gains = recordedScoreGains();
    expect(gains.length).toBeGreaterThan(0);
    expect(gains.every((gain) => gain <= SCORE_GAIN_CEILING)).toBe(true);
    expect(started.some((voice) => voice.wave === 'square')).toBe(false);
    expect(oscillators.some((osc) => osc.type === 'square')).toBe(false);
    const voices = recordedVoices();
    expect(voices.every((voice) => voice.filtered)).toBe(true);
    for (const voice of voices) {
      if (voice.wave === 'sawtooth') {
        expect(voice.filtered).toBe(true);
        expect(voice.peakHz).toBeLessThan(800);
      }
    }
  });

  it('crossfades from exploration into Showdown and stops cleanly', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    started.length = 0;
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MOVEMENT' })));
    expect(scoreEngine.snapshot().cue).toBe('explore');
    const exploreVoices = started.slice();
    expect(exploreVoices.length).toBeGreaterThan(0);
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true })));
    expect(scoreEngine.snapshot().cue).toBe('showdown');
    expect(scoreEngine.snapshot().playing).toBe(true);
    stopScore();
    expect(scoreEngine.snapshot().playing).toBe(false);
    expect(scoreEngine.snapshot().cue).toBe('silence');
    scoreEngine.resetForTests();
    expect(exploreVoices.every((voice) => voice.stopped)).toBe(true);
  });

  it('silences immediately when muted mid-score and stays stopped until unmuted', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    started.length = 0;
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES' })));
    expect(scoreEngine.snapshot().playing).toBe(true);
    const combatVoices = started.slice();
    soundEngine.setMuted(true);
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', muted: true })));
    expect(scoreEngine.snapshot().playing).toBe(false);
    scoreEngine.resetForTests();
    expect(combatVoices.every((voice) => voice.stopped)).toBe(true);
    const afterMute = started.length;
    scoreEngine.sync(selectScoreState(cueInput({ phase: 'MINIGAMES_AND_BOXES', showdown: true, muted: true })));
    expect(started.length).toBe(afterMute);
  });
});
