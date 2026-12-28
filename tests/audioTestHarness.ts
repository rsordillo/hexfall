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
    volume = 1;
    paused = true;
    currentTime = 0;
    playbackRate = 1;
    preload = 'auto';
    private listeners = new Map<string, Array<() => void>>();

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
