import { resetSfxEngineForTests } from '../web/src/lib/sfxEngine.ts';
import { scoreEngine } from '../web/src/lib/scoreEngine.ts';
import { soundEngine } from '../web/src/lib/soundEngine.ts';
import { stopVictoryFanfare } from '../web/src/lib/victoryFanfare.ts';

export interface MockAudioElement {
  src: string;
  loop: boolean;
  volume: number;
  paused: boolean;
  currentTime: number;
  playbackRate: number;
  preload: string;
  play: () => Promise<void>;
  pause: () => void;
  load: () => void;
  cloneNode: () => MockAudioElement;
  addEventListener: (type: string, listener: () => void) => void;
  removeAttribute: (name: string) => void;
}

const created: MockAudioElement[] = [];

export function createdAudio(): readonly MockAudioElement[] {
  return created;
}

export function installBrowserAudio(): void {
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

  class MockAudio implements MockAudioElement {
    src: string;
    loop = false;
    paused = true;
    currentTime = 0;
    playbackRate = 1;
    preload = 'auto';
    private currentVolume = 1;
    private listeners = new Map<string, Array<() => void>>();

    get volume() {
      return this.currentVolume;
    }

    set volume(value: number) {
      if (!Number.isFinite(value) || value < 0 || value > 1) {
        throw new DOMException(
          `Failed to set the 'volume' property on 'HTMLMediaElement': The volume provided (${value}) is outside the range [0, 1].`,
          'IndexSizeError',
        );
      }
      this.currentVolume = value;
    }

    constructor(src = '') {
      this.src = src;
      created.push(this);
    }

    play() {
      this.paused = false;
      return Promise.resolve();
    }

    pause() {
      this.paused = true;
    }

    load() {}

    removeAttribute(name: string) {
      if (name === 'src') this.src = '';
    }

    cloneNode() {
      const next = new MockAudio(this.src);
      next.loop = this.loop;
      next.volume = this.volume;
      next.playbackRate = this.playbackRate;
      return next;
    }

    addEventListener(type: string, listener: () => void) {
      const list = this.listeners.get(type) ?? [];
      list.push(listener);
      this.listeners.set(type, list);
    }
  }

  Object.defineProperty(globalThis, 'window', { value: globalThis, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: localStorageMock, configurable: true });
  Object.defineProperty(globalThis, 'Audio', { value: MockAudio, configurable: true, writable: true });
}

export function uninstallBrowserAudio(): void {
  stopVictoryFanfare();
  scoreEngine.resetForTests();
  resetSfxEngineForTests();
  soundEngine.resetForTests();
  created.length = 0;
  Reflect.deleteProperty(globalThis, 'Audio');
}
