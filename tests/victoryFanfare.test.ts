import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recordedVoices, resetVoiceLog } from '../web/src/lib/adventureSynth.ts';
import { soundEngine } from '../web/src/lib/soundEngine.ts';
import {
  playVictoryFanfare,
  stopVictoryFanfare,
  victoryFanfarePlaying,
} from '../web/src/lib/victoryFanfare.ts';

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
  stopVictoryFanfare();
  soundEngine.resetForTests();
  resetVoiceLog();
  started.length = 0;
  oscillators.length = 0;
  Reflect.deleteProperty(globalThis, 'AudioContext');
}

describe('victory fanfare', () => {
  beforeEach(() => {
    uninstallBrowserAudio();
  });

  afterEach(() => {
    uninstallBrowserAudio();
  });

  it('no-ops safely when AudioContext is unavailable', () => {
    Reflect.deleteProperty(globalThis, 'window');
    expect(() => {
      const handle = playVictoryFanfare();
      handle.stop();
      stopVictoryFanfare();
    }).not.toThrow();
    expect(started).toHaveLength(0);
    expect(victoryFanfarePlaying()).toBe(false);
  });

  it('respects mute and does not start voices', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.unlock();
    started.length = 0;
    soundEngine.setMuted(true);
    const handle = playVictoryFanfare();
    expect(soundEngine.isMuted()).toBe(true);
    expect(started).toHaveLength(0);
    expect(recordedVoices()).toHaveLength(0);
    expect(handle.playing()).toBe(false);
  });

  it('never schedules raw square buzzers or unfiltered sawtooth', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    playVictoryFanfare();
    expect(started.length).toBeGreaterThan(20);
    expect(started.some((voice) => voice.wave === 'square')).toBe(false);
    expect(oscillators.some((osc) => osc.type === 'square')).toBe(false);

    const voices = recordedVoices();
    expect(voices.length).toBeGreaterThan(20);
    expect(voices.every((voice) => voice.filtered)).toBe(true);
    expect(voices.some((voice) => voice.wave === 'square')).toBe(false);
    expect(voices.some((voice) => voice.wave === 'sawtooth')).toBe(true);
    for (const voice of voices) {
      if (voice.wave === 'sawtooth') {
        expect(voice.filtered).toBe(true);
        expect(voice.peakHz).toBeLessThan(800);
      }
    }
  });

  it('stops and cancels scheduled voices so the score cannot leak', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    const beforeFanfare = started.length;
    const handle = playVictoryFanfare();
    expect(handle.playing()).toBe(true);
    expect(victoryFanfarePlaying()).toBe(true);
    const fanfareVoices = started.slice(beforeFanfare);
    expect(fanfareVoices.length).toBeGreaterThan(0);
    handle.stop();
    expect(handle.playing()).toBe(false);
    expect(victoryFanfarePlaying()).toBe(false);
    expect(fanfareVoices.every((voice) => voice.stopped)).toBe(true);
    handle.stop();
    stopVictoryFanfare();
  });

  it('silences immediately when muted mid-fanfare', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    const beforeFanfare = started.length;
    playVictoryFanfare();
    expect(victoryFanfarePlaying()).toBe(true);
    const fanfareVoices = started.slice(beforeFanfare);
    soundEngine.setMuted(true);
    stopVictoryFanfare();
    expect(victoryFanfarePlaying()).toBe(false);
    expect(fanfareVoices.every((voice) => voice.stopped)).toBe(true);
    const afterMute = started.length;
    playVictoryFanfare();
    expect(started.length).toBe(afterMute);
  });
});
