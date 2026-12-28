import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MUSIC_TRACKS } from '../web/src/lib/audioCatalog.ts';
import { soundEngine } from '../web/src/lib/soundEngine.ts';
import {
  playVictoryFanfare,
  stopVictoryFanfare,
  victoryFanfarePlaying,
} from '../web/src/lib/victoryFanfare.ts';
import { createdAudio, installBrowserAudio, uninstallBrowserAudio } from './audioTestHarness.ts';

describe('victory fanfare', () => {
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
      const handle = playVictoryFanfare();
      handle.stop();
      stopVictoryFanfare();
    }).not.toThrow();
    expect(victoryFanfarePlaying()).toBe(false);
  });

  it('respects mute and does not start the fanfare track', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.unlock();
    soundEngine.setMuted(true);
    const handle = playVictoryFanfare();
    expect(soundEngine.isMuted()).toBe(true);
    expect(handle.playing()).toBe(false);
    expect(victoryFanfarePlaying()).toBe(false);
    expect(createdAudio().some((audio) => audio.src.includes('victory-fanfare') && !audio.paused)).toBe(false);
  });

  it('plays the bundled Victory Fanfare Short track', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    playVictoryFanfare();
    expect(victoryFanfarePlaying()).toBe(true);
    const fanfare = createdAudio().filter((audio) => audio.src === MUSIC_TRACKS.victory);
    expect(fanfare.length).toBeGreaterThan(0);
    expect(fanfare.some((audio) => !audio.paused && audio.loop === false)).toBe(true);
  });

  it('stops and cancels the fanfare so the score cannot leak', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    const handle = playVictoryFanfare();
    expect(handle.playing()).toBe(true);
    expect(victoryFanfarePlaying()).toBe(true);
    const fanfare = createdAudio().filter((audio) => audio.src.includes('victory-fanfare'));
    handle.stop();
    expect(handle.playing()).toBe(false);
    expect(victoryFanfarePlaying()).toBe(false);
    handle.stop();
    stopVictoryFanfare();
    expect(fanfare.length).toBeGreaterThan(0);
  });

  it('follows the Music slider while the fanfare is playing', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.setMusicVolume(1);
    soundEngine.unlock();
    playVictoryFanfare();
    const fanfare = createdAudio().find((audio) => audio.src === MUSIC_TRACKS.victory && !audio.paused);
    expect(fanfare).toBeTruthy();
    const start = fanfare!.volume;
    expect(start).toBeGreaterThan(0);
    soundEngine.setMusicVolume(0);
    expect(fanfare!.volume).toBe(0);
    soundEngine.setMusicVolume(0.5);
    expect(fanfare!.volume).toBeCloseTo(start * 0.5);
  });

  it('silences immediately when muted mid-fanfare', () => {
    installBrowserAudio();
    soundEngine.configure('host');
    soundEngine.setMuted(false);
    soundEngine.unlock();
    playVictoryFanfare();
    expect(victoryFanfarePlaying()).toBe(true);
    soundEngine.setMuted(true);
    expect(victoryFanfarePlaying()).toBe(false);
    playVictoryFanfare();
    expect(victoryFanfarePlaying()).toBe(false);
  });
});
