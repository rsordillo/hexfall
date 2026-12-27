import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { recordedVoices, resetVoiceLog } from '../web/src/lib/adventureSynth.ts';
import { gameSounds } from '../web/src/lib/gameSounds.ts';
import { soundEngine } from '../web/src/lib/soundEngine.ts';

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
}

const started: StartedVoice[] = [];
const oscillators: Array<MockNode & { type: OscillatorTypeName; frequency: MockParam; detune: MockParam; start: () => void; stop: () => void }> = [];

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
    const osc = Object.assign(node(), {
      type: 'sine' as OscillatorTypeName,
      frequency: param(440),
      detune: param(0),
      start() {
        started.push({ kind: 'oscillator', wave: osc.type });
      },
      stop() {},
    });
    oscillators.push(osc);
    return osc;
  }

  createBufferSource() {
    return Object.assign(node(), {
      buffer: null as AudioBuffer | null,
      start() {
        started.push({ kind: 'noise' });
      },
      stop() {},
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

const SOUND_CALLS: Array<() => void> = [
  () => gameSounds.join(),
  () => gameSounds.roundStart(),
  () => gameSounds.countdownTick(3),
  () => gameSounds.blindCountdownTick(2),
  () => gameSounds.blindGo(),
  () => gameSounds.moveThud(),
  () => gameSounds.tileCollapse(),
  () => gameSounds.pickup(),
  () => gameSounds.craft('shield'),
  () => gameSounds.craft('medkit'),
  () => gameSounds.craft('extraLife'),
  () => gameSounds.craft('doubleMove'),
  () => gameSounds.clash(),
  () => gameSounds.win(),
  () => gameSounds.loss(),
  () => gameSounds.draw(),
  () => gameSounds.murderSting(),
  () => gameSounds.accuseSuspense(),
  () => gameSounds.accuseCorrect(),
  () => gameSounds.accuseWrong(),
  () => gameSounds.mysteryOpen(),
  () => gameSounds.memoryStep(2),
  () => gameSounds.memoryCue(),
  () => gameSounds.coinFlip(),
  () => gameSounds.mysteryReward(),
  () => gameSounds.mysteryBust(),
  () => gameSounds.showdown(),
  () => gameSounds.victory(),
  () => gameSounds.cannon(),
  () => gameSounds.quickDrawGo(),
  () => gameSounds.quickDrawPenalty(),
  () => gameSounds.crackingWarn(),
];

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
  soundEngine.resetForTests();
  resetVoiceLog();
  started.length = 0;
  oscillators.length = 0;
  Reflect.deleteProperty(globalThis, 'AudioContext');
}

describe('grand-adventure audio', () => {
  beforeEach(() => {
    uninstallBrowserAudio();
  });

  afterEach(() => {
    uninstallBrowserAudio();
  });

  it('no-ops safely when AudioContext is unavailable', () => {
    Reflect.deleteProperty(globalThis, 'window');
    expect(() => {
      for (const call of SOUND_CALLS) call();
      gameSounds.unlock();
      gameSounds.toggleMute();
    }).not.toThrow();
    expect(started).toHaveLength(0);
  });

  it('respects mute and does not start voices', () => {
    installBrowserAudio();
    gameSounds.configure('host');
    gameSounds.unlock();
    started.length = 0;
    gameSounds.setMuted(true);
    for (const call of SOUND_CALLS) call();
    expect(gameSounds.isMuted()).toBe(true);
    expect(started).toHaveLength(0);
    expect(recordedVoices()).toHaveLength(0);
  });

  it('never schedules raw square buzzers or unfiltered sawtooth', () => {
    installBrowserAudio();
    gameSounds.configure('host');
    gameSounds.setMuted(false);
    for (const call of SOUND_CALLS) call();
    expect(started.length).toBeGreaterThan(0);
    expect(started.some((voice) => voice.wave === 'square')).toBe(false);
    expect(oscillators.some((osc) => osc.type === 'square')).toBe(false);

    const voices = recordedVoices();
    expect(voices.length).toBeGreaterThan(0);
    expect(voices.every((voice) => voice.filtered)).toBe(true);
    expect(voices.some((voice) => voice.wave === 'square')).toBe(false);
    for (const voice of voices) {
      if (voice.wave === 'sawtooth') {
        expect(voice.filtered).toBe(true);
        expect(voice.peakHz).toBeLessThan(800);
      }
    }
  });

  it('keeps the mute toggle working after adventure cues play', () => {
    installBrowserAudio();
    gameSounds.configure('phone');
    gameSounds.setMuted(false);
    gameSounds.roundStart();
    expect(started.length).toBeGreaterThan(0);
    expect(gameSounds.toggleMute()).toBe(true);
    const afterMute = started.length;
    gameSounds.victory();
    expect(started.length).toBe(afterMute);
    expect(gameSounds.toggleMute()).toBe(false);
    gameSounds.pickup();
    expect(started.length).toBeGreaterThan(afterMute);
  });
});
