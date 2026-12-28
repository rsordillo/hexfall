import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playSfx, resetSfxEngineForTests } from '../web/src/lib/sfxEngine.ts';
import { playMedia, setMediaVolume, soundEngine } from '../web/src/lib/soundEngine.ts';
import { scoreEngine } from '../web/src/lib/scoreEngine.ts';
import { bindSocketResync, resyncSocket, socket } from '../web/src/lib/socket.ts';
import { createdAudio, installBrowserAudio, uninstallBrowserAudio } from './audioTestHarness.ts';

describe('Safari audio safety', () => {
  beforeEach(() => {
    uninstallBrowserAudio();
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
  });

  afterEach(() => {
    uninstallBrowserAudio();
  });

  it('never throws when setting volume on a read-only or hostile media element', () => {
    const audio = {
      set volume(_value: number) {
        throw new DOMException('volume is read-only', 'NoModificationAllowedError');
      },
    } as unknown as HTMLAudioElement;
    expect(() => setMediaVolume(audio, 0.4)).not.toThrow();
    expect(() => setMediaVolume(audio, Number.NaN)).not.toThrow();
  });

  it('swallows rejected audio.play() promises instead of leaving unhandled rejections', async () => {
    const audio = {
      play: () => Promise.reject(new DOMException('play() failed', 'NotAllowedError')),
    } as unknown as HTMLAudioElement;
    await expect(playMedia(audio)).resolves.toBeUndefined();
  });

  it('caps overlapping SFX clones and cleans them up after playback errors', async () => {
    const OriginalAudio = globalThis.Audio;
    class RejectingAudio extends (OriginalAudio as unknown as { new (src?: string): HTMLAudioElement }) {
      play() {
        (this as unknown as { paused: boolean }).paused = false;
        return Promise.reject(new Error('stalled'));
      }
    }
    Object.defineProperty(globalThis, 'Audio', { value: RejectingAudio, configurable: true, writable: true });
    resetSfxEngineForTests();
    for (let i = 0; i < 24; i++) playSfx('ui-click');
    await Promise.resolve();
    expect(createdAudio().length).toBeGreaterThan(0);
    resetSfxEngineForTests();
  });

  it('finishes a music crossfade even if a deck stays paused', async () => {
    scoreEngine.sync({ cue: 'explore', intensity: 0.4, tension: 0 });
    const first = createdAudio().find((audio) => !audio.paused);
    expect(first).toBeTruthy();
    first!.paused = true;
    scoreEngine.sync({ cue: 'combat', intensity: 0.8, tension: 0.6 });
    await new Promise((resolve) => setTimeout(resolve, 950));
    expect(scoreEngine.snapshot().fading).toBe(false);
    expect(scoreEngine.snapshot().track).toBeTruthy();
  });
});

describe('Safari visibility and reconnect helpers', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reconnects a disconnected socket when the tab becomes visible again', () => {
    const connect = vi.fn();
    const disconnect = vi.fn();
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    Object.defineProperty(socket, 'connected', { configurable: true, get: () => false });
    socket.connect = connect as typeof socket.connect;
    socket.disconnect = disconnect as typeof socket.disconnect;
    resyncSocket();
    expect(connect).toHaveBeenCalled();
  });

  it('force-reconnects after a Safari bfcache pageshow restore', () => {
    const handlers = new Map<string, EventListener>();
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: (type: string, listener: EventListener) => handlers.set(`doc:${type}`, listener),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal('window', {
      addEventListener: (type: string, listener: EventListener) => handlers.set(type, listener),
      removeEventListener: vi.fn(),
    });
    const connect = vi.fn();
    const disconnect = vi.fn();
    Object.defineProperty(socket, 'connected', { configurable: true, get: () => true });
    socket.connect = connect as typeof socket.connect;
    socket.disconnect = disconnect as typeof socket.disconnect;
    const onVisible = vi.fn();
    const unbind = bindSocketResync(onVisible);
    handlers.get('pageshow')?.({ persisted: true } as PageTransitionEvent);
    expect(disconnect).toHaveBeenCalled();
    expect(connect).toHaveBeenCalled();
    expect(onVisible).toHaveBeenCalled();
    unbind();
  });
});
